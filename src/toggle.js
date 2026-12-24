import { setTimeout as delay } from "node:timers/promises";
import { toggleTarget, associatedMic } from "../ui/model.js";

const operations = new Set();
export const reconnectHelp =
  "Could not reconnect. Power on the device, check Bluetooth in Windows and try again.";

// A disabled default immediately stops being the default. Persist the original
// ID before the write so another press cannot disable the fallback endpoint.
export async function changeEndpoint(
  row,
  adapter,
  remember,
  progress,
  current,
  { wait = delay, hold = false } = {},
) {
  const devices = await adapter.list(true);
  const device = toggleTarget(row, devices);
  if (!current()) return;
  if (!device || device.status === "Unknown")
    throw Error(
      "Device unavailable. Reconnect it or select a device in the inspector.",
    );
  const { id } = device;
  const mic = row.includeMic !== false && associatedMic(device, devices);
  if (operations.has(id) || (mic && operations.has(mic.id))) return;
  if (mic) operations.add(mic.id);
  operations.add(id);
  const read = async () =>
    (await adapter.list(true)).find((d) => d.id === id && d.flow === row.flow)
      ?.status;
  try {
    if (mic) {
      if (mic.status === "Unknown")
        throw Error(
          "Check the microphone in Sound Control Panel or turn off Include associated microphone.",
        );
      if (!row.id) await remember(id);
      if (current())
        await changeHeadset(
          [device, mic],
          adapter,
          hold,
          progress,
          current,
          wait,
        );
      return;
    }
    if (hold && (device.display || device.status !== "Enabled")) {
      throw Error(
        "Hold requires connected Bluetooth audio. Tap to toggle or reconnect.",
      );
    }
    if (device.status === "Enabled") {
      if (!row.id) await remember(id);
      if (!current()) return;
      if (hold) {
        let result;
        try {
          result = await adapter.change("disconnect", device);
        } catch {
          if ((await read()) === "Disconnected") return;
          throw Error(
            "Bluetooth disconnect failed. Check Windows Bluetooth settings.",
          );
        }
        if (result === "requested") {
          for (let i = 0; i < 20 && current(); i++) {
            if ((await read()) === "Disconnected") return;
            await wait(300);
          }
          throw Error(
            "Bluetooth audio disconnect not confirmed. Check Bluetooth settings in Windows.",
          );
        }
        throw Error(
          "Bluetooth audio disconnect unavailable. Use Windows Bluetooth settings.",
        );
      }
      await adapter.change("disable", device);
      for (let i = 0; i <= 15; i++) {
        const after = await read();
        if (after === "Disabled") return;
        if (i < 15) await wait(250);
      }
      throw Error(
        "Disable not confirmed. Check the device in Sound Control Panel.",
      );
    }
    if (device.status === "Disabled") {
      await adapter.change("enable", device);
      for (let i = 0; i <= 15; i++) {
        const status = await read();
        if (status === "Enabled") return;
        if (status === "Disconnected" && !device.display) break;
        if (i < 15) await wait(250);
      }
      const after = await read();
      if (after === "Enabled") return;
      if (after === "Disabled")
        throw Error(
          "Enable failed. Try enabling the device in Sound Control Panel.",
        );
    }
    if (!current()) return;
    if (device.display)
      throw Error(
        "No monitor audio connection. Wake the display and check HDMI or DisplayPort.",
      );
    progress();
    // The driver can finish a connection before the helper returns.
    try {
      await adapter.change("reconnect", device);
    } catch {
      if ((await read()) === "Enabled") return;
      throw Error(reconnectHelp);
    }
    const deadline = Date.now() + 12000;
    for (let i = 0; i < 20 && current() && Date.now() < deadline; i++) {
      await wait(600);
      if ((await read()) === "Enabled") return;
    }
    throw Error(reconnectHelp);
  } finally {
    operations.delete(id);
    if (mic) operations.delete(mic.id);
  }
}

// Issue both profile requests before waiting. Drivers may couple the profiles
// or reject the second request because the first already affected both.
async function changeHeadset(pair, adapter, hold, progress, current, wait) {
  const active = (d) => d.status === "Enabled";
  const disabled = (d) => d.status === "Disabled";
  const offline = (d) => d.status === "Disconnected";
  const read = async () => {
    const snapshot = await adapter.list(true);
    return pair.map(
      (original) =>
        snapshot.find(
          (d) => d.id === original.id && d.flow === original.flow,
        ) ?? { ...original, status: "Unknown" },
    );
  };
  const request = async (command, targets) => {
    // Verify the resulting Windows states even when an individual call fails.
    await Promise.allSettled(
      targets.map(async (d) => adapter.change(command, d)),
    );
  };
  const verify = async (done, tries, interval) => {
    for (let i = 0; i <= tries && current(); i++) {
      const states = await read();
      if (done(states)) return states;
      if (i < tries) await wait(interval);
    }
    if (current())
      throw Error(
        "Headset change incomplete. Check both playback and microphone in Windows Sound and Bluetooth settings.",
      );
  };
  if (hold) {
    const connected = pair.filter(active);
    if (!connected.length)
      throw Error("No connected Bluetooth profile. Tap to reconnect.");
    await request("disconnect", connected);
    await verify(
      (states) =>
        states.every((d, i) => (disabled(pair[i]) ? disabled(d) : offline(d))),
      20,
      300,
    );
    return;
  }
  if (active(pair[0])) {
    await request("disable", pair.filter(active));
    await verify(
      (states) =>
        states.every((d, i) =>
          offline(pair[i]) ? offline(d) || disabled(d) : disabled(d),
        ),
      15,
      250,
    );
    return;
  }
  let states = pair;
  if (pair.some(disabled)) {
    await request("enable", pair.filter(disabled));
    states = await verify(
      (list) => list.every((d) => active(d) || offline(d)),
      15,
      250,
    );
  }
  if (!current() || !states || states.every(active)) return;
  progress();
  await request("reconnect", states.filter(offline));
  await verify((list) => list.every(active), 20, 600);
}

export function reconnectFrame(index) {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">
  <rect width="144" height="144" fill="#14232d"/>
  <circle cx="72" cy="56" r="40" stroke="#354957" stroke-width="7" fill="none"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M72 16A40 40 0 0 1 112 56" transform="rotate(${(index % 12) * 30} 72 56)" stroke="#6ee7c2" stroke-width="7"/>
  <path d="M56 42L87 71L71 83V29L87 41L56 70" stroke="#94caff" stroke-width="5"/>
  </g><text x="72" y="124" text-anchor="middle" font-size="18" font-family="Arial" fill="#ffffff">Reconnecting</text></svg>`;
  return "data:image/svg+xml;base64," + Buffer.from(markup).toString("base64");
}
