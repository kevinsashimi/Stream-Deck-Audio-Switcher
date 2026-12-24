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
    async change(command, device) {
      if (
        !device.id ||
        !["disable", "enable", "reconnect", "disconnect"].includes(command)
      )
        throw Error("Invalid endpoint command");
      return (await run([command, device.flow, device.id])).trim();
    },
    async list(allStates = false) {
      const data = await run(allStates ? ["endpoints"] : []);
      return data
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [flow, selected, id, name, status, display, group] =
            line.split("\t");
          if (!id || !name || !["input", "output"].includes(flow))
            throw Error("Invalid endpoint");
          const device = { flow, id, name, active: selected === "1" };
          if (allStates) {
            if (/^[1-9]\d*$/.test(group)) device.bluetoothGroup = group;
            device.display = display === "1";
            device.status =
              {
                1: "Enabled",
                2: "Disabled",
                4: "Disconnected",
                8: "Disconnected",
              }[status] || "Unknown";
          }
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
