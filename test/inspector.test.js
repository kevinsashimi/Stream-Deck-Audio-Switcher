import { chromium } from "playwright-core";
import { existsSync } from "node:fs";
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
          JSON.stringify({ action: "test", payload: { settings } }),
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
                },
                { id: "m", name: "Mic", flow: "input", active: false },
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
  await page.click("[title=earbuds]");
  assert.equal(
    await page.locator("[title=earbuds]").getAttribute("aria-pressed"),
    "true",
  );
  await page.setInputFiles("input[type=file]", dir + "/brand.png");
  await page.waitForSelector('[title="Custom image"]');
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
            "body,article,section,.look,.tiles,.bar,.pick,.pair",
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
  await page.locator(".remove").first().click();
  assert.equal((await saved()).rows.length, 1);
  assert.deepEqual(errors, []);
});
