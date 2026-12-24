import { pickIcon } from "./picker.js";
import deck, { SingletonAction } from "@elgato/streamdeck";
import { plan, state, toggleId, toggleRow, muteTarget } from "../ui/model.js";
import { audio } from "./adapter.js";
import { render } from "./render.js";

const adapter = audio();
const keys = new Map();
const empty = {};
function shortName(name) {
  const chars = Array.from(name);
  return chars.length > 11
    ? chars.slice(0, 7).join("") + "…" + chars.slice(-3).join("")
    : name;
}
let pending = Promise.resolve(),
  busy = 0;
// Serialize across keys so a rapid second press sees the first write.
function schedule(task) {
  busy++;
  pending = pending
    .then(task)
    .catch(() => deck.logger.error("Stream Deck update failed"))
    .finally(() => busy--);
}
function list() {
  return adapter.list([...keys.values()].some((key) => key.toggle));
}
function display(key, devices, error) {
  const { rows, last } = key;
  if (key.toggle) {
    const row = rows[0],
      device = muteTarget(row, devices);
    const label = error
      ? "Audio error"
      : !device
        ? "Offline"
        : device.muted == null
          ? "Unknown"
          : "";
    return {
      row,
      on: device?.muted === false,
      label,
      title:
        row.showName && device
          ? row.alias?.trim() || shortName(device.name)
          : "",
    };
  }
  const { current, next } = plan(rows, devices, last);
  const row = current || next || rows[0] || empty;
  const label = error
    ? "Audio error"
    : !rows.length
      ? "Set up"
      : !next
        ? "Offline"
        : "";
  const name = current && devices.find((d) => d.id === current.id)?.name;
  const visible = current && (current.showName ?? rows.length > 1);
  return {
    row,
    on: !!current,
    label,
    title: visible ? current.alias?.trim() || shortName(name || "") : "",
  };
}
async function update(pressed) {
  let devices = [],
    error = "";
  try {
    devices = await list();
  } catch {
    error =
      "Check Windows Audio service and reinstall if audio.exe is missing or blocked.";
  }
  if (pressed && keys.has(pressed)) {
    const key = keys.get(pressed);
    const next = key.toggle
      ? key.rows[0]
      : plan(key.rows, devices, key.last).next;
    if (!error && next) {
      try {
        if (key.toggle) {
          if (muteTarget(next, devices)?.muted == null)
            throw Error("Unavailable");
          await adapter.toggle(next);
          devices = await list();
        } else {
          await adapter.select(next);
          devices = await list();
          if (state(next, devices) !== "on") throw Error("Not applied");
          key.last = next.uid;
        }
        key.warning = "";
      } catch {
        key.warning = key.toggle
          ? "Mute unavailable. Check the selected device in Windows Sound and retry."
          : "Switch failed. Check both defaults in Windows Sound, reconnect devices and retry.";
        try {
          devices = await list();
        } catch {
          devices = [];
          error = "Check the Windows Audio service.";
        }
      }
    }
    if (error || !next || key.warning) await key.action.showAlert();
  }
  for (const key of keys.values()) {
    const { action } = key;
    const { row, on, label, title } = display(key, devices, error);
    if (key.row !== row || key.label !== label || key.on !== on) {
      await action.setImage(render(row, on, label));
      Object.assign(key, { row, label, on });
    }
    if (key.title !== title) {
      await action.setTitle(title);
      key.title = title;
    }
    if (deck.ui.action?.id === action.id) {
      const payload = { devices, error: error || key.warning || "" };
      const hash = JSON.stringify(payload);
      if (key.sent !== hash) {
        await deck.ui.sendToPropertyInspector(payload);
        key.sent = hash;
      }
    }
  }
}
class Switcher extends SingletonAction {
  manifestId = "com.kevinsashimi.audio.switch";
  rows(settings) {
    return this.manifestId === toggleId
      ? [toggleRow(settings.rows?.[0])]
      : settings.rows || [];
  }
  onWillAppear({ action, payload }) {
    keys.set(action.id, {
      action,
      toggle: this.manifestId === toggleId,
      rows: this.rows(payload.settings),
    });
    schedule(() => update());
  }
  onDidReceiveSettings({ action, payload }) {
    const key = keys.get(action.id);
    if (key) {
      key.rows = this.rows(payload.settings);
      key.warning = "";
      schedule(() => update());
    }
  }
  onWillDisappear({ action }) {
    keys.delete(action.id);
  }
  onKeyDown({ action }) {
    schedule(() => update(action.id));
  }
  async onSendToPlugin({ action, payload }) {
    if (payload?.request === "pickIcon") {
      if (deck.ui.action?.id !== action.id) return;
      const reply = { picker: payload.id };
      try {
        reply.image = await pickIcon();
      } catch {
        reply.error =
          "Could not open the image. Choose a local PNG, JPEG or WebP and retry.";
      }
      if (deck.ui.action?.id === action.id)
        await deck.ui.sendToPropertyInspector(reply);
      return;
    }
    const key = keys.get(action.id);
    if (key) {
      key.sent = null;
      schedule(() => update());
    }
  }
  onPropertyInspectorDidAppear(ev) {
    this.onSendToPlugin(ev);
  }
}
class Toggle extends Switcher {
  manifestId = toggleId;
}
deck.actions.registerAction(new Switcher());
deck.actions.registerAction(new Toggle());
class SoundShortcut extends SingletonAction {
  constructor(destination) {
    super();
    this.destination = destination;
    this.manifestId = "com.kevinsashimi.audio." + destination;
  }
  async onKeyDown({ action }) {
    try {
      await adapter.open(this.destination);
    } catch {
      deck.logger.error(
        "Windows could not open the sound shortcut: " + this.destination,
      );
      await action.showAlert();
    }
  }
}
for (const destination of ["settings", "panel"])
  deck.actions.registerAction(new SoundShortcut(destination));
deck.connect();
setInterval(() => {
  if (keys.size && !busy) schedule(() => update());
}, 1500);
