import test from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import {
  plan,
  state,
  paths,
  toggleLook,
  customizePreset,
  toggleTarget,
  toggleRow,
} from "../ui/model.js";
import { audio } from "../src/adapter.js";
import { render } from "../src/render.js";
const a = { id: "a", uid: "1", flow: "output" },
  b = { id: "b", uid: "2", flow: "output" },
  mic = { id: "m", uid: "3", flow: "input" };
const devices = (...active) =>
  [a, b, mic].map((d) => ({ ...d, active: active.includes(d.id) }));
test("single selects directly, even if already active", () => {
  for (const list of [devices(), devices("a")])
    assert.equal(plan([a], list).next, a);
  assert.equal(plan([], devices()).next, undefined);
});
test("order, wrap, offline skip, all missing, reconnect and external change", () => {
  const rows = [a, { ...a, id: "gone", uid: "x" }, b];
  assert.equal(plan(rows, devices("a")).next, b);
  assert.equal(plan(rows, devices("b"), "1").next, a);
  assert.equal(plan(rows, [], "1").next, undefined);
  assert.equal(plan(rows, [b]).next, b);
  assert.equal(plan(rows, devices("a")).current, a);
  assert.equal(plan(rows, devices("m")).current, undefined);
});
test("mixed defaults use last active row and honor external deselection", () => {
  const rows = [a, mic, b];
  assert.equal(plan(rows, devices("a", "m"), "1").next, mic);
  assert.equal(plan(rows, devices("a", "m"), "3").next, b);
  assert.equal(plan(rows, devices("b", "m"), "2").next, a);
  assert.equal(plan(rows, devices("b", "m"), "1").current, mic);
});
test("pair requires both active, missing mic skips entire pair", () => {
  const pair = { ...a, mic: "m" };
  assert.equal(state(pair, devices("a")), "off");
  assert.equal(state(pair, devices("a", "m")), "on");
  assert.equal(plan([pair, b], [a, b]).next, b);
  assert.equal(state({ ...a, flow: "input" }, devices("a")), "missing");
});
test("adapter parses Unicode, isolates flows and includes only explicit pairs", async () => {
  const calls = [];
  const mock = audio(async (args) => {
    calls.push(args);
    return "output\t1\ta\t音声\ninput\t0\tm\tMic\n";
  });
  assert.deepEqual((await mock.list())[0], {
    flow: "output",
    active: true,
    id: "a",
    name: "音声",
  });
  for (const row of [a, { ...mic, mic: "unused" }, { ...a, mic: "m" }])
    await mock.select(row);
  assert.deepEqual(calls, [
    [],
    ["select", "a", ""],
    ["select", "", "m"],
    ["select", "a", "m"],
  ]);
});
test("all glyphs use independent palettes, custom PNG gets correct tint and alpha composite", () => {
  const decode = (data) => Buffer.from(data.split(",")[1], "base64");
  for (const icon of Object.keys(paths)) {
    const svg = decode(render({ icon, on: "#abcdef" }, true)).toString();
    assert.ok(svg.includes(paths[icon]) && svg.includes("#abcdef"));
    assert.ok(
      !decode(render({ icon, on: "#abcdef" }, false))
        .toString()
        .includes("#abcdef"),
    );
  }
  const png = new PNG({ width: 144, height: 144 });
  png.data.fill(0);
  png.data.fill(255, 0, 4);
  const row = {
    icon: "custom",
    centered: true,
    custom: "data:image/png;base64," + PNG.sync.write(png).toString("base64"),
    preserveColors: false,
    off: "#aabbcc",
    offBg: "#112233",
  };
  assert.equal(
    PNG.sync
      .read(decode(render(row, false)))
      .data.subarray(0, 8)
      .toString("hex"),
    "aabbccff112233ff",
  );
});

import { Resvg } from "@resvg/resvg-js";
test("on and off artwork is centered within one pixel on both axes", () => {
  for (const icon of Object.keys(paths)) {
    for (const active of [true, false]) {
      const markup = Buffer.from(
        render({ icon }, active).split(",")[1],
        "base64",
      ).toString();
      const { pixels, width, height } = new Resvg(markup).render();
      const x = [],
        y = [];
      for (let i = 0; i < width * height; i++) {
        if (Math.abs(pixels[4 * i] - pixels[0]) > 30) {
          x.push(i % width);
          y.push(Math.floor(i / width));
        }
      }
      for (const axis of [x, y]) {
        assert.ok(axis.length > 0);
        assert.ok(
          Math.abs(Math.min(...axis) + Math.max(...axis) - 143) <= 2,
          icon,
        );
      }
    }
  }
});

test("toggle follows only the selected direction and never substitutes a missing fixed device", async () => {
  const row = toggleRow();
  assert.equal(toggleTarget(row, devices("a", "m")).id, "a");
  assert.equal(toggleTarget(row, devices("b", "m")).id, "b");
  assert.equal(
    toggleTarget({ ...row, flow: "input" }, devices("b", "m")).id,
    "m",
  );
  assert.equal(toggleTarget({ ...row, id: "a" }, [b, mic]), undefined);
  const calls = [];
  const mock = audio(async (args) => {
    calls.push(args);
    return "input\t1\tm\tMic\t1\noutput\t0\ta\tDesk\t2\t1\noutput\t0\tb\tWireless\t8\n";
  });
  const list = await mock.list(true);
  assert.deepEqual(
    list.map((d) => d.status),
    ["Enabled", "Disabled", "Disconnected"],
  );
  assert.equal(list[1].display, true);
  assert.equal(list[0].display, false);
  await mock.change("disable", mic);
  await mock.change("enable", a);
  await assert.rejects(mock.change("disable", row));
  assert.deepEqual(calls, [
    ["endpoints"],
    ["disable", "input", "m"],
    ["enable", "output", "a"],
  ]);
});
test("disabled slash is optional and limited to disabled custom artwork", () => {
  const png = new PNG({ width: 144, height: 144 });
  png.data.fill(0);
  const row = toggleRow({
    icon: "custom",
    centered: true,
    custom: "data:image/png;base64," + PNG.sync.write(png).toString("base64"),
  });
  const center = (on) =>
    PNG.sync
      .read(Buffer.from(render(row, on).split(",")[1], "base64"))
      .data.subarray(4 * (144 * 72 + 72), 4 * (144 * 72 + 72) + 3)
      .toString("hex");
  assert.equal(center(false), row.off.slice(1));
  assert.equal(center(true), row.onBg.slice(1));
  row.slash = false;
  assert.equal(center(false), row.offBg.slice(1));
});

test("legacy custom artwork follows Enabled while Offline stays independent of the disabled slash", () => {
  const png = new PNG({ width: 144, height: 144 });
  png.data.fill(255);
  const custom =
    "data:image/png;base64," + PNG.sync.write(png).toString("base64");
  const row = toggleRow({ icon: "custom", custom, centered: true });
  const offline = toggleLook(row, "offline");
  assert.equal(offline.slash, false);
  assert.equal(offline.custom, custom);
  assert.match(render(offline, false, ""), /^data:image\/png/);
  row.offline.icon = "earbuds";
  assert.equal(toggleLook(row, "off").icon, "custom");
  assert.equal(toggleLook(row, "offline").icon, "earbuds");
  assert.equal(toggleLook(row, "on").custom, custom);
});

test("preserve colors bypasses tint while retaining backgrounds and independent state preferences", () => {
  const png = new PNG({ width: 144, height: 144 });
  png.data.fill(0);
  png.data.set([32, 128, 240, 255], 4 * (144 * 10 + 10));
  const row = toggleRow({
    icon: "custom",
    custom: "data:image/png;base64," + PNG.sync.write(png).toString("base64"),
    centered: true,
    on: "#102622",
    onBg: "#6ee7c2",
  });
  const pixels = (mode) =>
    PNG.sync
      .read(
        Buffer.from(
          render(toggleLook(row, mode), mode === "on").split(",")[1],
          "base64",
        ),
      )
      .data.subarray(4 * (144 * 10 + 10), 4 * (144 * 10 + 10) + 8)
      .toString("hex");
  assert.equal(row.on, "#392a09");
  assert.equal(pixels("on"), "0b8071ff07391eff");
  row.preserveColors = true;
  row.disabled.preserveColors = true;
  row.offline.preserveColors = true;
  assert.equal(pixels("on"), "2080f0ff07391eff");
  assert.equal(pixels("off"), "2080f0ff1b222cff");
  assert.equal(pixels("offline"), "2080f0ff241e19ff");
  row.disabled.preserveColors = false;
  assert.notEqual(pixels("off"), "2080f0ff1b222cff");
  assert.equal(pixels("on"), "2080f0ff07391eff");
  assert.equal(toggleRow({ on: "#123456", onBg: "#6ee7c2" }).on, "#123456");
  assert.equal(
    toggleRow({ ...row, on: "#102622", onBg: "#6ee7c2" }).onBg,
    "#6ee7c2",
  );
});

test("previous automatically preserved Toggle uploads start tinted once", () => {
  const row = toggleRow({
    icon: "custom",
    custom: "sample",
    on: "#392a09",
    onBg: "#ffe073",
    paletteVersion: 2,
    preserveColors: true,
  });
  assert.equal(row.preserveColors, false);
  assert.equal(toggleLook(row, "on").on, "#56ff78");
  assert.equal(
    toggleRow({ ...row, preserveColors: true }).preserveColors,
    true,
  );
});

test("opaque uploads migrate to a green Enabled rim once and honor custom colors and text choices", () => {
  const png = new PNG({ width: 144, height: 144 });
  png.data.fill(255);
  const old = { on: "#ffe073", onBg: "#392a09" };
  const row = toggleRow({
    paletteVersion: 2,
    icon: "custom",
    custom: "data:image/png;base64," + PNG.sync.write(png).toString("base64"),
    centered: true,
    uploadColors: old,
  });
  assert.equal(row.showStatus, false);
  const edge = (mode) =>
    PNG.sync
      .read(
        Buffer.from(
          render(toggleLook(row, mode), mode === "on").split(",")[1],
          "base64",
        ),
      )
      .data.subarray(0, 4)
      .toString("hex");
  assert.equal(edge("on"), "56ff78ff");
  assert.equal(edge("off"), "939ea9ff");
  assert.equal(edge("offline"), "ffba65ff");
  row.preserveColors = true;
  assert.equal(edge("on"), "ffffffff");
  const chosen = toggleRow({ ...row, uploadColors: old, showStatus: false });
  assert.deepEqual(chosen.uploadColors, old);
  assert.equal(chosen.showStatus, false);
});

test("presets cover all states without overwriting existing artwork or custom colors", () => {
  const original = toggleRow({
    icon: "custom",
    custom: "image",
    off: "#989898",
    offline: { off: "#aaaaaa" },
    showStatus: true,
  });
  const row = structuredClone(original);
  for (const [preset, on, off] of [
    ["Ice Blue", "#93c5fd", "#64748b"],
    ["Soft Mint", "#83e3bd", "#60736d"],
    ["Lavender", "#c4b5fd", "#716c85"],
    ["Warm Gold", "#fcd782", "#827568"],
  ]) {
    row.preset = preset;
    assert.equal(toggleLook(row, "on").on, on);
    assert.equal(toggleLook(row, "on").enabledRim, false);
    assert.equal(toggleLook(row, "off").off, off);
    assert.equal(toggleLook(row, "offline").off, "#ffba65");
  }
  row.preset = "";
  assert.deepEqual(row, original);
  row.preset = "Soft Mint";
  customizePreset(row);
  assert.equal(row.uploadColors.on, "#83e3bd");
  assert.equal(row.off, "#60736d");
  assert.equal(row.custom, "image");
  assert.equal(row.showStatus, true);
});
