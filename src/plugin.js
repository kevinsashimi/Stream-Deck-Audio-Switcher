import { pickIcon } from "./picker.js";
import deck, { SingletonAction } from "@elgato/streamdeck";
import { plan, state } from "../ui/model.js";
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
async function update(pressed) {
  let devices = [],
    error = "";
  try {
    devices = await adapter.list();
  } catch {
    error =
      "Check Windows Audio service and reinstall if audio.exe is missing or blocked.";
  }
  if (pressed && keys.has(pressed)) {
    const key = keys.get(pressed);
    const { next } = plan(key.rows, devices, key.last);
    if (!error && next) {
      try {
        await adapter.select(next);
        devices = await adapter.list();
        if (state(next, devices) !== "on") throw Error("Not applied");
        key.last = next.uid;
        key.warning = "";
      } catch {
        key.warning =
          "Switch failed. Check both defaults in Windows Sound, reconnect devices and retry.";
        try {
          devices = await adapter.list();
        } catch {
          devices = [];
          error = "Check the Windows Audio service.";
        }
      }
    }
    if (error || !next || key.warning) await key.action.showAlert();
  }
  for (const key of keys.values()) {
    const { rows, action, last } = key;
    const { current, next } = plan(rows, devices, last);
    const row = current || next || rows[0] || empty;
    const label = error
      ? "Audio error"
      : !rows.length
        ? "Set up"
        : !next
          ? "Offline"
          : "";
    if (key.row !== row || key.label !== label || key.on !== !!current) {
      await action.setImage(render(row, !!current, label));
      Object.assign(key, { row, label, on: !!current });
    }
    const name = current && devices.find((d) => d.id === current.id)?.name;
    const visible = current && (current.showName ?? rows.length > 1);
    const title = visible ? current.alias?.trim() || shortName(name || "") : "";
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
  onWillAppear({ action, payload }) {
    keys.set(action.id, { action, rows: payload.settings.rows || [] });
    schedule(() => update());
  }
  onDidReceiveSettings({ action, payload }) {
    const key = keys.get(action.id);
    if (key) {
      key.rows = payload.settings.rows || [];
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
deck.actions.registerAction(new Switcher());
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
