import test from "node:test";
import assert from "node:assert/strict";
import { changeEndpoint, reconnectFrame } from "../src/toggle.js";

function scenario(states, hold = false, result = "requested", flow = "input") {
  const events = [];
  const row = { id: "target", flow, behavior: "bluetooth" };
  const adapter = {
    async list() {
      return [
        { ...row, status: states.length > 1 ? states.shift() : states[0] },
      ];
    },
    async change(command, device) {
      events.push([command, device.id]);
      if (command === "disconnect") return result;
    },
  };
  const press = () =>
    changeEndpoint(
      row,
      adapter,
      () => assert.fail("fixed target"),
      () => events.push("spinner"),
      () => true,
      { hold, wait: async () => {} },
    );
  return { events, press, adapter };
}
test("disabled Bluetooth input is enabled before requesting reconnect and waiting for availability", async () => {
  const { events, press } = scenario([
    "Disabled",
    "Disconnected",
    "Disconnected",
    "Disconnected",
    "Enabled",
  ]);
  await press();
  assert.deepEqual(events, [
    ["enable", "target"],
    "spinner",
    ["reconnect", "target"],
  ]);
});
test("already connected after enable skips reconnect", async () => {
  const { events, press } = scenario(["Disabled", "Enabled"]);
  await press();
  assert.deepEqual(events, [["enable", "target"]]);
});
test("driver acceptance alone is not a connection, timeout permits retry", async () => {
  const states = ["Disconnected"];
  const { events, press } = scenario(states);
  await assert.rejects(press(), /Could not reconnect/);
  states.push("Enabled");
  await press();
  assert.equal(events.filter((e) => e === "spinner").length, 2);
  assert.equal(
    new Set(Array.from({ length: 12 }, (_, i) => reconnectFrame(i))).size,
    12,
  );
  assert.equal(reconnectFrame(0), reconnectFrame(12));
});
test("unknown state and a missing endpoint never write to a different device", async () => {
  const { events, press, adapter } = scenario(["Unknown"]);
  await assert.rejects(press());
  adapter.list = async () => [
    { id: "other", flow: "input", active: true, status: "Enabled" },
  ];
  await assert.rejects(press());
  assert.deepEqual(events, []);
});
test("driver disconnect waits for a disconnected endpoint without disabling it", async () => {
  const { press, events } = scenario(
    ["Enabled", "Enabled", "Disconnected"],
    true,
  );
  await press();
  assert.deepEqual(events, [["disconnect", "target"]]);
});
test("Bluetooth only never falls back and rejects an unchanged connection", async () => {
  for (const result of ["unsupported", "requested"]) {
    const { press, events } = scenario(["Enabled"], true, result);
    await assert.rejects(press(), /disconnect/);
    assert.deepEqual(events, [["disconnect", "target"]]);
  }
});
test("tap ignores legacy Bluetooth mode", async () => {
  const { press, events } = scenario(["Enabled", "Disabled"]);
  await press();
  assert.deepEqual(events, [["disable", "target"]]);
});
test("hold never enables or reconnects an inactive device", async () => {
  for (const status of ["Disabled", "Disconnected"]) {
    const { press, events } = scenario([status], true);
    await assert.rejects(press(), /connected Bluetooth/);
    assert.deepEqual(events, []);
  }
});
test("endpoint mode never treats a still-enabled endpoint as success", async () => {
  const { press, events } = scenario(["Enabled"]);
  await assert.rejects(press(), /Disable not confirmed/);
  assert.deepEqual(events, [["disable", "target"]]);
});

test("Tap bypasses Bluetooth for a display and waits for slow endpoint changes", async () => {
  const { press, adapter, events } = scenario([], false, "requested", "output");
  const states = [
    "Enabled",
    ...Array(10).fill("Enabled"),
    "Disabled",
    "Disabled",
    ...Array(8).fill("Disconnected"),
    "Enabled",
  ];
  adapter.list = async () => [
    { id: "target", flow: "output", display: true, status: states.shift() },
  ];
  await press();
  await press();
  assert.deepEqual(events, [
    ["disable", "target"],
    ["enable", "target"],
  ]);
  assert.equal(states.length, 0);
});

test("disconnected monitor never triggers a wireless retry or a fallback device write", async () => {
  const { press, adapter, events } = scenario([], false, "requested", "output");
  adapter.list = async () => [
    { id: "target", flow: "output", display: true, status: "Disconnected" },
  ];
  await assert.rejects(press(), /HDMI/);
  assert.deepEqual(events, []);
});
