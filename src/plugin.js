import { changeEndpoint, reconnectFrame } from "./toggle.js";
import { pickIcon } from "./picker.js";
import deck, { SingletonAction } from "@elgato/streamdeck";
import {
  plan,
  state,
  holdMs,
  toggleId,
  toggleRow,
  toggleLook,
  artwork,
  toggleTarget,
} from "../ui/model.js";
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
      device = toggleTarget(row, devices);
    const label = error
      ? "Audio error"
      : device?.status === "Unknown"
        ? "Unknown"
        : "";
    const mode =
      !device || device.status === "Disconnected"
        ? "offline"
        : device.status === "Enabled"
          ? "on"
          : "off";
    const status = mode === "offline" ? "Offline" : device?.status;
    const settings = artwork(row, mode);
    return {
      row,
      mode,
      on: mode === "on",
      label,
      title: label
        ? ""
        : settings.showStatus
          ? status
          : mode !== "offline" && row.showName && device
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
function available(devices) {
  return devices.filter((d) => !d.status || d.status === "Enabled");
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
    const next = plan(key.rows, available(devices), key.last).next;
    if (!error && next) {
      try {
        await adapter.select(next);
        devices = await list();
        if (state(next, available(devices)) !== "on")
          throw Error("Not applied");
        key.last = next.uid;
        key.warning = "";
      } catch {
        key.warning =
          "Switch failed. Check both defaults in Windows Sound, reconnect devices and retry.";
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
  const online = available(devices);
  for (const key of keys.values()) {
    const visibleDevices = key.toggle ? devices : online;
    if (
      key.toggle &&
      !key.working &&
      key.rows[0].restoreId &&
      toggleTarget(key.rows[0], devices)?.status === "Enabled"
    ) {
      await remember(key, "");
    }
    const { action } = key;
    if (!key.animating) {
      const { row, on, label, title, mode } = display(
        key,
        visibleDevices,
        error,
      );
      if (
        key.row !== row ||
        key.label !== label ||
        key.on !== on ||
        key.mode !== mode
      ) {
        await action.setImage(
          render(mode && !label ? toggleLook(row, mode) : row, on, label),
        );
        Object.assign(key, { row, label, on, mode });
      }
      if (key.title !== title) {
        await action.setTitle(title);
        key.title = title;
      }
    }
    if (deck.ui.action?.id === action.id) {
      const payload = {
        devices: visibleDevices,
        restoreId: key.rows[0]?.restoreId || "",
        error: error || (key.animating ? "Reconnecting…" : key.warning) || "",
      };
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
async function remember(key, id) {
  key.rows[0].restoreId = id;
  await key.action.setSettings({ rows: key.rows });
}

class Toggle extends Switcher {
  manifestId = toggleId;

  onKeyDown({ action }) {
    const key = keys.get(action.id);
    if (!key || key.working || key.press) return;
    const press = { start: performance.now(), consumed: false };
    key.press = press;
    press.timer = setTimeout(() => {
      if (keys.get(action.id) !== key || key.press !== press) return;
      press.consumed = true;
      this.execute(action, true).catch(() =>
        deck.logger.error("Toggle failed"),
      );
    }, holdMs);
  }

  onKeyUp({ action }) {
    const key = keys.get(action.id);
    if (!key?.press) return;
    const press = key.press;
    clearTimeout(press.timer);
    delete key.press;
    if (!press.consumed)
      return this.execute(action, performance.now() - press.start >= holdMs);
  }

  onDidReceiveSettings(event) {
    const key = keys.get(event.action.id);
    const previous = key?.rows[0];
    super.onDidReceiveSettings(event);
    if (
      key?.press &&
      (previous.flow !== key.rows[0].flow ||
        previous.id !== key.rows[0].id ||
        previous.includeMic !== key.rows[0].includeMic)
    ) {
      clearTimeout(key.press.timer);
      delete key.press;
    }
  }

  onWillDisappear(event) {
    clearTimeout(keys.get(event.action.id)?.press?.timer);
    super.onWillDisappear(event);
  }

  async execute(action, hold) {
    const key = keys.get(action.id);
    if (!key || key.working) return;
    key.working = true;
    key.warning = "";
    const row = key.rows[0];
    const current = () =>
      keys.get(action.id) === key &&
      key.rows[0].flow === row.flow &&
      key.rows[0].id === row.id &&
      key.rows[0].includeMic === row.includeMic;
    let timer;
    const animate = () => {
      key.animating = true;
      let frame = 0;
      const tick = () => {
        if (current()) action.setImage(reconnectFrame(frame++)).catch(() => {});
      };
      action.setTitle("").catch(() => {});
      tick();
      timer = setInterval(tick, 100);
      schedule(() => update());
    };
    try {
      await changeEndpoint(
        row,
        adapter,
        (id) => remember(key, id),
        animate,
        current,
        { hold },
      );
    } catch (err) {
      if (current()) {
        key.warning = err.code
          ? "Windows could not change this endpoint. Check Sound Control Panel."
          : err.message;
        await action.showAlert();
      }
    } finally {
      clearInterval(timer);
      key.working = key.animating = false;
      key.row = key.title = undefined;
      schedule(() => update());
    }
  }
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
