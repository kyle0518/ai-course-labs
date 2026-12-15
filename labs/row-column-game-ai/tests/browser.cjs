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
  const take = id => click('[data-move="' + id + '"]');
  assert.equal(await text("#turn"), "Your turn");
  await click("#rules");
  assert.ok(await page.locator("#guide").isVisible());
  await click("#rules");
  await click("#hint");
  assert.match(await text("#notice"), /R1.*\+2/);
  assert.equal(await page.locator(".space.chosen").count(), 5);
  await take("r1");
  await page.waitForFunction(() => document.querySelectorAll("#log li").length === 2);
  assert.equal(await text("#score0"), "5");
  assert.equal(await text("#turn"), "Your turn");
  await click("#undo");
  assert.equal(await text("#score0"), "0");
  assert.equal(await text("#score1"), "0");
  await take("c1");
  await click("#reset");
  await page.waitForTimeout(560);
  assert.equal(await page.locator("#log li").count(), 0);
  await click("#two");
  await click("summary");
  await page.locator("#position").fill("11/1");
  await click("#custom button");
  assert.match(await text("#error"), /equal/);
  await page.locator("#position").fill("10/11");
  await click("#custom button");
  await take("c1");
  assert.equal(await text("#turn"), "Player 2’s turn");
  assert.ok(await page.locator('[data-move="r1"]').isDisabled());
  await take("c2");
  assert.equal(await text("#turn"), "Player 1 wins!");
  assert.match(await text("#notice"), /2 : 1/);
  await click("#undo");
  assert.equal(await text("#turn"), "Player 2’s turn");
  await click("#ai");
  await click("#new");
  assert.equal(await page.locator(".space").count(), 25);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}
