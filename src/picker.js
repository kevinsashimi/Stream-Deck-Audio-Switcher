import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { promisify } from "node:util";

// The inspector can request a dialog but cannot specify a filesystem path.
export async function pickIcon() {
  const { stdout: path } = await promisify(execFile)(
    resolve("picker.exe"),
    [],
    { encoding: "utf8" },
  );
  if (!path) return null;
  const bytes = await readFile(path);
  let type;
  if (bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") type = "png";
  else if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") type = "jpeg";
  else if (
    bytes.toString("latin1", 0, 4) === "RIFF" &&
    bytes.toString("latin1", 8, 12) === "WEBP"
  )
    type = "webp";
  else throw new Error("Unsupported image");
  return `data:image/${type};base64,${bytes.toString("base64")}`;
}
