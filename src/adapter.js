import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve } from "node:path";
export function audio(
  run = async (args) =>
    (
      await promisify(execFile)(resolve("audio.exe"), args, {
        windowsHide: true,
        timeout: 5000,
      })
    ).stdout,
) {
  return {
    async open(destination) {
      if (!["settings", "panel"].includes(destination))
        throw Error("Unknown sound shortcut");
      await run([destination]);
    },
    async toggle(row) {
      await run(["toggle", row.flow, row.id || ""]);
    },
    async list(readMute = false) {
      const data = await run(readMute ? ["volumes"] : []);
      return data
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [flow, selected, id, name, mute] = line.split("\t");
          if (!id || !name || !["input", "output"].includes(flow))
            throw Error("Invalid endpoint");
          const device = { flow, id, name, active: selected === "1" };
          if (readMute)
            device.muted = mute === "1" ? true : mute === "0" ? false : null;
          return device;
        });
    },
    async select(row) {
      await run([
        "select",
        ...(row.flow === "input" ? ["", row.id] : [row.id, row.mic || ""]),
      ]);
    },
  };
}
