"use strict";
// Optional acceptance test: use a local Chromium binary or Playwright's browser.
const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const root = path.resolve(__dirname, "../site");
const allowed = {"index.html":"text/html; charset=utf-8", "engine.js":"text/javascript",
                 "app.js":"text/javascript", "style.css":"text/css"};
const server = http.createServer((req, res) => {
  const name = req.url === "/demo/" ? "index.html" : req.url.replace(/^\/demo\//, "");
  if (!Object.hasOwn(allowed, name)) { res.writeHead(404).end(); return; }
  res.setHeader("Content-Type", allowed[name]);
  fs.createReadStream(path.join(root, name)).pipe(res);
});

async function main() {
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined, headless: true
  });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({viewport: {width, height: width < 500 ? 860 : 960}});
      const errors = [];
      page.on("pageerror", e => errors.push(e.message));
      page.on("response", r => { if (r.status() >= 400) errors.push(r.url()); });
      page.setDefaultTimeout(5000);
      await page.goto("http://127.0.0.1:" + server.address().port + "/demo/");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
      if (process.env.SCREENSHOT_DIR) {
        await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,
          path.basename(path.dirname(__dirname)) + "-" + width + ".png"),fullPage:true});
      }
      const click = selector => page.locator(selector).click();
      const text = selector => page.locator(selector).textContent();
      await exercise(page, click, text);
      assert.deepEqual(errors, []);
      console.log("Chromium", browser.version(), width + "px: passed");
      await page.close();
    }
  } finally { await browser.close(); }
}

main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => server.close());

async function exercise(page, click, text) {
  assert.equal(await text("#progress"), "Move 0 / 10");
  assert.equal(await page.locator(".tile.pick small").count(), 1);
  await click("#next");
  assert.equal(await text("#progress"), "Move 1 / 10");
  await click("#prev");
  await click('[data-method="sweep"]');
  assert.equal(await text("#progress"), "Move 0 / 12");
  await click('[data-method="ida"]');
  await click("#play");
  await page.waitForFunction(() => document.querySelector("#progress").textContent === "Move 1 / 10");
  await click("#play");
  assert.equal(await text("#play"), "Play");
  await click("#start");
  await page.locator("#line").fill("101");
  await click("button[type=submit]");
  await click("#next");
  await click("#next");
  assert.match(await text("#instruction"), /cleared in 2/);
  assert.ok(await page.locator("#next").isDisabled());
  await page.locator("#line").fill("000");
  await click("button[type=submit]");
  assert.ok(await page.locator("#play").isDisabled());
  await page.locator("#line").fill("201");
  await click("button[type=submit]");
  assert.match(await text("#error"), /zeros/);
  await click("#random");
  assert.equal(await text("#error"), "");
  await page.locator("#line").fill("111111111111");
  await click("button[type=submit]");
  assert.equal(await page.locator(".tile").count(), 12);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}
