import { Resvg } from "@resvg/resvg-js";
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  cpSync,
  rmSync,
} from "node:fs";
import { glyph, svg } from "./ui/model.js";
import manifest from "./manifest.json" with { type: "json" };
const dir = "dist/" + manifest.UUID + ".sdPlugin";
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
cpSync("manifest.json", dir + "/manifest.json");
cpSync("ui/index.html", dir + "/ui/index.html");
cpSync("ui/style.css", dir + "/ui/style.css");
await build({
  entryPoints: ["ui/inspector.js"],
  bundle: true,
  outfile: dir + "/ui/inspector.js",
});
writeFileSync(
  dir + "/symbol.svg",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="28" height="28">${glyph("speaker", "white")}</svg>`,
);
for (const width of [256, 512])
  writeFileSync(
    dir + "/brand" + (width === 512 ? "@2x" : "") + ".png",
    new Resvg(svg({ icon: "headphones" }, true), {
      fitTo: { mode: "width", value: width },
    })
      .render()
      .asPng(),
  );
const localZig =
  ".tools/ziglang/zig" + (process.platform === "win32" ? ".exe" : "");
for (const [name, flags] of [
  ["audio", ["-lole32"]],
  ["picker", ["-Wl,--subsystem,windows", "-lcomdlg32"]],
]) {
  execFileSync(
    existsSync(localZig) ? localZig : "zig",
    [
      "cc",
      "-target",
      "x86_64-windows-gnu",
      "-municode",
      "-Os",
      "-s",
      `src/${name}.c`,
      ...flags,
      "-o",
      dir + "/" + name + ".exe",
    ],
    {
      stdio: "inherit",
      env: {
        ZIG_GLOBAL_CACHE_DIR: process.cwd() + "/.tools/zig-cache",
        ...process.env,
      },
    },
  );
  rmSync(dir + "/" + name + ".pdb", { force: true });
}
await build({
  entryPoints: ["src/plugin.js"],
  platform: "node",
  target: "node24",
  bundle: true,
  format: "cjs",
  outfile: dir + "/plugin.js",
});
writeFileSync(
  dir + "/licenses.txt",
  [
    "@elgato/streamdeck",
    "@elgato/utils",
    "@elgato/streamdeck/node_modules/@elgato/schemas",
    "zod",
    "ws",
    "pngjs",
  ]
    .map(
      (pkg) =>
        pkg + "\n" + readFileSync("node_modules/" + pkg + "/LICENSE", "utf8"),
    )
    .join("\n"),
);
