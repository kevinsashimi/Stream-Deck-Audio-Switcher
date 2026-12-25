import { chromium } from "playwright-core";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
test("inspector registration, narrow layout, pairing, presets, upload, reset, ordering and per-key persistence", async (t) => {
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROMIUM_PATH ||
      (existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined),
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 280, height: 480 } });
  page.setDefaultTimeout(3000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.createImageBitmap = undefined;
    window.sent = [];
    window.WebSocket = class {
      constructor() {
        window.socket = this;
        queueMicrotask(() => this.onopen());
      }
      send(data) {
        sent.push(JSON.parse(data));
      }
    };
  });
  const dir = resolve("dist/com.kevinsashimi.audio.sdPlugin");
  await page.route("http://localhost/*", (route) =>
    route.fulfill({
      path: dir + "/ui/" + new URL(route.request().url()).pathname.slice(1),
    }),
  );
  async function open(settings = {}, key = "key") {
    await page.goto("http://localhost/index.html");
    await page.evaluate(
      ({ settings, key }) => {
        window.connectElgatoStreamDeckSocket(
          1,
          key,
          "registerPropertyInspector",
          "{}",
          JSON.stringify({
            action: key === "toggle" ? "com.kevinsashimi.audio.toggle" : "test",
            payload: { settings },
          }),
        );
        socket.onmessage({
          data: JSON.stringify({
            event: "sendToPropertyInspector",
            payload: {
              devices: [
                {
                  id: "a",
                  name: "Long device name ".repeat(10),
                  flow: "output",
                  active: true,
                  bluetoothGroup: "1",
                  status: "Enabled",
                },
                {
                  id: "m",
                  name: "Mic",
                  flow: "input",
                  active: true,
                  bluetoothGroup: "1",
                  status: "Disabled",
                },
              ],
            },
          }),
        });
      },
      { settings, key },
    );
    assert.deepEqual(await page.evaluate(() => sent[0]), {
      uuid: key,
      event: "registerPropertyInspector",
    });
  }
  const saved = () =>
    page.evaluate(
      () => sent.filter((x) => x.event === "setSettings").at(-1).payload,
    );
  await open();
  await page.click("#add");
  await page.selectOption("[aria-label=Device]", "a");
  await page.selectOption('[aria-label="Pair microphone"]', "m");
  await page.setViewportSize({ width: 260, height: 480 });
  for (const name of [
    "soundbar",
    "stereo speakers",
    "headset",
    "television",
    "Bluetooth speaker",
    "laptop",
    "audio interface",
  ]) {
    await page.click(`.tiles [title="${name}"]`);
    assert.equal((await saved()).rows[0].icon, name);
    assert.equal(
      await page.locator('.tiles [aria-pressed="true"]').getAttribute("title"),
      name,
    );
  }
  await open(await saved());
  assert.equal(
    await page.locator('.tiles [aria-pressed="true"]').getAttribute("title"),
    "audio interface",
  );
  await page.click("[title=monitor]");
  assert.equal((await saved()).rows[0].icon, "monitor");
  assert.equal(
    await page.locator("[title=monitor]").getAttribute("aria-pressed"),
    "true",
  );
  await page.click("[title=earbuds]");
  assert.equal(
    await page.locator("[title=earbuds]").getAttribute("aria-pressed"),
    "true",
  );
  const show = page.getByLabel("Show name").first();
  const alias = page.getByLabel("Key label").first();
  assert.equal(await show.isChecked(), false);
  await show.check();
  await alias.fill("Soundbar");
  await show.uncheck();
  assert.equal((await saved()).rows[0].showName, false);
  async function choose(image) {
    await page.click(".upload");
    const request = await page.evaluate(() => sent.at(-1));
    assert.equal(request.event, "sendToPlugin");
    assert.equal(request.payload.request, "pickIcon");
    await page.evaluate(
      ({ picker, image }) => {
        socket.onmessage({
          data: JSON.stringify({
            event: "sendToPropertyInspector",
            payload: { picker, image },
          }),
        });
      },
      { picker: request.payload.id, image },
    );
  }
  await choose(null);
  assert.equal((await saved()).rows[0].icon, "earbuds");
  await choose("data:image/png;base64,aW52YWxpZA==");
  await page.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("decoded"),
  );
  assert.equal((await saved()).rows[0].icon, "earbuds");
  await choose(
    "data:image/png;base64," +
      readFileSync(dir + "/brand.png").toString("base64"),
  );
  await page.waitForSelector('[title="Custom image"]');
  const preserve = page.getByLabel("Preserve original image colors");
  assert.equal(await preserve.isChecked(), true);
  assert.equal(await page.locator("input[type=color]:disabled").count(), 2);
  assert.equal(await page.locator("input[type=color]:enabled").count(), 2);
  for (const type of ["paste", "drop"]) {
    await preserve.uncheck();
    const before = (await saved()).rows[0].custom;
    await page.evaluate(async (type) => {
      const c = document.createElement("canvas");
      c.width = c.height = 256;
      const ctx = c.getContext("2d");
      ctx.fillStyle = type === "paste" ? "#223344" : "#112233";
      ctx.fillRect(0, 0, 256, 256);
      const blob = await new Promise((done) => c.toBlob(done));
      const dt = new DataTransfer();
      dt.items.add(new File([blob], "icon.png", { type: "image/png" }));
      if (type === "paste")
        document.dispatchEvent(new ClipboardEvent(type, { clipboardData: dt }));
      else
        document
          .querySelector("article")
          .dispatchEvent(new DragEvent(type, { dataTransfer: dt }));
    }, type);
    await page.waitForFunction(
      (before) => sent.at(-1).payload.rows[0].custom !== before,
      before,
    );
    assert.equal(await preserve.isChecked(), true);
    assert.equal((await saved()).rows[0].preserveColors, true);
  }
  await preserve.uncheck();
  await page
    .locator("input[type=color]")
    .first()
    .evaluate((el) => {
      el.value = "#aa2255";
      el.dispatchEvent(new Event("input"));
      el.dispatchEvent(new Event("change"));
    });
  assert.equal((await saved()).rows[0].on, "#aa2255");
  await page.click('[title="Reset on colors"]');
  assert.equal((await saved()).rows[0].on, "#102622");
  for (const width of [260, 280, 320, 360]) {
    await page.setViewportSize({ width, height: 480 });
    assert.deepEqual(
      await page.evaluate(() =>
        [
          ...document.querySelectorAll(
            "body,article,section,.caption,.look,.tiles,.bar,.pick,.pair",
          ),
        ]
          .filter((el) => el.scrollWidth > el.clientWidth + 1)
          .map((x) => x.className),
      ),
      [],
    );
  }
  await page.click("#add");
  await page.selectOption("section:visible [aria-label=Direction]", "input");
  await page.selectOption("section:visible [aria-label=Device]", "m");
  await page.locator(".up").last().click();
  const settings = await saved();
  assert.deepEqual(
    settings.rows.map((x) => x.id),
    ["m", "a"],
  );
  assert.equal(settings.rows[1].mic, "m");
  await open({}, "key2");
  assert.equal(await page.locator("article").count(), 0);
  await open(settings);
  await page.locator(".summary").last().click();
  await page.waitForFunction(
    () => document.querySelector('[alt="on preview"]')?.naturalWidth === 144,
  );
  assert.equal(
    await page.locator('[title="Custom image"]').getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(
    await page.locator("section:visible [type=text]").inputValue(),
    "Soundbar",
  );
  assert.equal(await page.getByLabel("Show name").first().isChecked(), false);
  assert.equal(await preserve.isChecked(), false);
  const removeUpload = page.getByRole("button", {
    name: "Remove uploaded icon",
  });
  await removeUpload.click();
  const removed = await saved();
  assert.equal(removed.rows[1].icon, "earbuds");
  assert.equal(removed.rows[1].custom, undefined);
  assert.equal(removed.rows[1].centered, undefined);
  assert.deepEqual(removed.rows[0], settings.rows[0]);
  await open(removed);
  await page.locator(".summary").last().click();
  assert.equal(await removeUpload.count(), 0);
  assert.equal(await page.locator('[title="Custom image"]').count(), 0);
  await page.locator(".remove").first().click();
  assert.equal((await saved()).rows.length, 1);
  await page.setViewportSize({ width: 260, height: 520 });
  await open({}, "toggle");
  assert.equal(await page.locator("#add").isVisible(), false);
  assert.equal(await page.locator(".pair").isVisible(), false);
  assert.equal(
    await page.locator('[title="on icon tint"]').inputValue(),
    "#93c5fd",
  );
  assert.equal(
    await page.locator('[title="on background"]').inputValue(),
    "#10151c",
  );
  const enabledText = page.getByLabel("Show Enabled text");
  assert.equal(await enabledText.isChecked(), false);
  const picker = page.getByLabel("Color preset");
  assert.equal(await picker.inputValue(), "Ice Blue");
  for (const [name, ink] of [
    ["Soft Mint", "#83e3bd"],
    ["Lavender", "#c4b5fd"],
    ["Warm Gold", "#fcd782"],
    ["Ice Blue", "#93c5fd"],
  ]) {
    await picker.selectOption(name);
    assert.equal(
      await page.locator('[title="on icon tint"]').inputValue(),
      ink,
    );
    assert.equal((await saved()).rows[0].preset, name);
  }
  await enabledText.check();
  const include = page.getByLabel("Include associated microphone");
  assert.equal(await include.isChecked(), true);
  assert.equal(await page.getByText("Mic: Mic · Disabled").count(), 1);
  await include.uncheck();
  assert.equal((await saved()).rows[0].includeMic, false);
  await open(await saved(), "toggle");
  assert.equal(await enabledText.isChecked(), true);
  assert.equal(await picker.inputValue(), "Ice Blue");
  assert.equal(await include.isChecked(), false);
  assert.match(await page.locator("#status").textContent(), /^Enabled/);
  await page.selectOption("[aria-label=Direction]", "input");
  assert.equal(await include.count(), 0);
  assert.match(await page.locator("#status").textContent(), /^Disabled/);
  assert.equal(
    await page.locator("[aria-label=Device] option:checked").textContent(),
    "Follow Windows default",
  );
  await page.selectOption("[aria-label=Device]", "m");
  assert.equal(await page.getByLabel("On press").count(), 0);
  assert.equal(await page.getByText(/Hold 750 ms/).count(), 1);
  const slash = page.getByLabel("Show slash when disabled");
  assert.equal(await slash.isChecked(), true);
  const preview = page.locator('[alt="off preview"]');
  const before = await preview.getAttribute("src");
  await slash.uncheck();
  assert.notEqual(await preview.getAttribute("src"), before);
  await page.click('[aria-label="Disabled"]');
  assert.equal(await page.getByLabel("Show Disabled text").isChecked(), false);
  await page.click('[title="headset"]');
  await page.click('[aria-label="Offline"]');
  assert.equal(
    await page.locator('[title="microphone"]').getAttribute("aria-pressed"),
    "true",
  );
  await page.click('[title="earbuds"]');
  const offline = page.locator('[alt="offline preview"]');
  const original = await offline.getAttribute("src");
  await page.locator('[title="offline background"]').evaluate((el) => {
    el.value = "#345678";
    el.dispatchEvent(new Event("input"));
    el.dispatchEvent(new Event("change"));
  });
  assert.notEqual(await offline.getAttribute("src"), original);
  await page.click('[title="Reset offline colors"]');
  assert.equal(await offline.getAttribute("src"), original);
  assert.equal(await page.getByLabel("Show Offline text").isChecked(), false);
  assert.equal(await picker.inputValue(), "");
  await choose(
    "data:image/png;base64," +
      readFileSync(dir + "/brand.png").toString("base64"),
  );
  await page.waitForSelector('[title="Custom image"]');
  assert.equal(await preserve.isChecked(), false);
  await preserve.check();
  assert.equal(
    await page.locator('[title="offline icon tint"]').isDisabled(),
    true,
  );
  await preserve.uncheck();
  const toggleSettings = await saved();
  assert.equal(toggleSettings.rows[0].icon, "microphone");
  assert.equal(toggleSettings.rows[0].disabled.icon, "headset");
  assert.equal(toggleSettings.rows[0].offline.icon, "custom");
  assert.equal(toggleSettings.rows[0].offline.showStatus, false);
  assert.equal(toggleSettings.rows[0].id, "m");
  await open(toggleSettings, "toggle");
  await page.click('[aria-label="Offline"]');
  await page.waitForFunction(
    () =>
      document.querySelector('[alt="offline preview"]').naturalWidth === 144,
  );
  assert.equal(await preserve.isChecked(), false);
  assert.match(await offline.getAttribute("src"), /^data:image\/png/);
  assert.equal(await page.getByLabel("Show Offline text").isChecked(), false);
  assert.equal(toggleSettings.rows[0].behavior, undefined);
  assert.equal(await slash.isChecked(), false);
  assert.equal(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    true,
  );
  await removeUpload.click();
  const cleared = (await saved()).rows[0];
  assert.equal(cleared.offline.icon, "earbuds");
  assert.equal(cleared.offline.custom, undefined);
  assert.deepEqual(cleared.disabled, toggleSettings.rows[0].disabled);
  assert.equal(cleared.icon, "microphone");
  const legacy = {
    icon: "custom",
    custom: toggleSettings.rows[0].offline.custom,
  };
  await open(
    {
      rows: [
        {
          ...legacy,
          flow: "input",
          disabled: { ...legacy },
          offline: { ...legacy },
        },
      ],
    },
    "toggle",
  );
  await page.click('[aria-label="Disabled"]');
  await removeUpload.click();
  assert.equal((await saved()).rows[0].disabled.icon, undefined);
  assert.equal((await saved()).rows[0].custom, legacy.custom);
  await page.click('[aria-label="Offline"]');
  await page.click('[title="laptop"]');
  await removeUpload.click();
  assert.equal((await saved()).rows[0].offline.icon, "laptop");
  await page.click('[aria-label="Enabled"]');
  await removeUpload.click();
  assert.equal((await saved()).rows[0].icon, "microphone");
  assert.ok(!JSON.stringify(await saved()).includes("data:image"));
  await open(
    {
      rows: [
        {
          ...legacy,
          on: "#ffffff",
          onBg: "#6ee7c2",
          paletteVersion: 2,
          preserveColors: false,
        },
      ],
    },
    "toggle",
  );
  const tint = page.locator('[title="on icon tint"]');
  const bg = page.locator('[title="on background"]');
  assert.equal(await preserve.isChecked(), false);
  assert.equal(await tint.inputValue(), "#56ff78");
  assert.equal(await bg.inputValue(), "#07391e");
  await preserve.check();
  await open(await saved(), "toggle");
  assert.equal(await preserve.isChecked(), true);
  await choose(legacy.custom);
  await page.waitForFunction(() => sent.some((e) => e.event === "setSettings"));
  assert.equal(await preserve.isChecked(), false);
  await page.click('[title="Reset on colors"]');
  assert.equal(await tint.inputValue(), "#56ff78");
  await page.click('[title="speaker"]');
  assert.equal(await tint.inputValue(), "#392a09");
  assert.equal(await bg.inputValue(), "#ffe073");
  assert.deepEqual(errors, []);
});
