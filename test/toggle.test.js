import test from "node:test";
import assert from "node:assert/strict";
import { changeEndpoint, reconnectFrame } from "../src/toggle.js";

function scenario(states) {
  const events = [];
  const row = { id: "target", flow: "input" };
  const adapter = {
    async list() {
      return [
        { ...row, status: states.length > 1 ? states.shift() : states[0] },
      ];
    },
    async change(command, device) {
      events.push([command, device.id]);
    },
  };
  const press = () =>
    changeEndpoint(
      row,
      adapter,
      () => assert.fail("fixed target"),
      () => events.push("spinner"),
      () => true,
      async () => {},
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
