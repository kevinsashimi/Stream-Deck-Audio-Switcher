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
    async list() {
      const data = await run([]);
      return data
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => {
          const [flow, selected, id, name] = line.split("\t");
          if (!id || !name || !["input", "output"].includes(flow))
            throw Error("Invalid endpoint");
          return { flow, id, name, active: selected === "1" };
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
