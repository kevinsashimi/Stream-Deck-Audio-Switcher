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
import { glyph, svg, toggleLook, toggleRow } from "./ui/model.js";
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
const toggleColors = toggleLook(toggleRow(), "on");
const shortcuts = {
  toggle: [toggleColors.onBg, '<path d="M32 6V31M20 13A24 24 0 1 0 44 13"/>'],
  settings: [
    "#bba5ff",
    '<path d="M8 14H17M27 14H56M8 32H37M47 32H56M8 50H21M31 50H56"/><circle cx="22" cy="14" r="5"/><circle cx="42" cy="32" r="5"/><circle cx="26" cy="50" r="5"/>',
  ],
  panel: [
    "#94caff",
    '<rect x="5" y="9" width="54" height="46" rx="5"/><path d="M5 19H59M17 33H23L32 26V48L23 41H17Z M40 30Q48 37 40 44"/>',
  ],
};
for (const [id, [bg, shapes]] of Object.entries(shortcuts)) {
  for (const key of [false, true]) {
    const size = key ? 144 : 28;
    const ink = id === "toggle" ? toggleColors.on : "#102622";
    const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">${key ? `<rect width="64" height="64" fill="${bg}"/>` : ""}<g transform="${key ? "translate(8 8) scale(.75)" : "scale(1)"}" fill="none" stroke="${key ? ink : "white"}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">${shapes}</g></svg>`;
    writeFileSync(dir + "/" + id + (key ? "-key" : "") + ".svg", image);
  }
}
const localZig =
  ".tools/ziglang/zig" + (process.platform === "win32" ? ".exe" : "");
for (const [name, flags] of [
  ["audio", ["-lole32", "-lshell32", "-lcfgmgr32"]],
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
