"use strict";
// Serve the built artifact at the project subpath, not at the origin root.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const {chromium} = require("playwright");
const root = path.join(__dirname, "../_site");
const prefix = "/ai-course-labs/";
const mimes = {".html":"text/html; charset=utf-8", ".js":"text/javascript", ".mjs":"text/javascript",
               ".css":"text/css", ".svg":"image/svg+xml"};
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, "http://localhost").pathname;
  if (!pathname.startsWith(prefix)) { res.writeHead(404).end(); return; }
  const name = pathname.slice(prefix.length) + (pathname.endsWith("/") ? "index.html" : "");
  if (!/^[a-z0-9._/-]+$/.test(name) || name.split("/").includes("..") ||
      !Object.hasOwn(mimes, path.extname(name))) { res.writeHead(404).end(); return; }
  const absolute = path.join(root, name);
  if (!fs.statSync(absolute,{throwIfNoEntry:false})?.isFile()) { res.writeHead(404).end(); return; }
  res.setHeader("Content-Type", mimes[path.extname(name)]);
  fs.createReadStream(absolute).pipe(res);
});

async function main() {
  const mlp = await import("../labs/mlp-regression/site/engine.js");
  function expected(settings) {
    const job = mlp.experiment(settings);
    job.advance(1200);
    return job.snapshot().history.at(-1).valid.mse;
  }
  const adam = expected({optimizer:"adam"}), sgd = expected({optimizer:"sgd"}),
    linear = expected({activation:"linear"});
  await new Promise(resolve => server.listen(0,"127.0.0.1",resolve));
  const url = "http://127.0.0.1:" + server.address().port + prefix;
  const browser = await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH || undefined});
  try {
    for (const width of [390,1280]) {
      const page = await browser.newPage({viewport:{width,height:950}});
      page.setDefaultTimeout(8000);
      const errors = [];
      page.on("pageerror",e=>errors.push(e.message));
      page.on("response",r=>{ if (r.status()>=400) errors.push(String(r.status()) + " " + r.url()); });
      const open = name => page.getByRole("link",{name}).click();
      const value = id => page.locator(id).textContent();
      const click = id => page.locator(id).click();
      const fit = () => page.waitForFunction(() => document.querySelector("#status")?.textContent === "Comparison complete");
      const safeWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const screenshot = async name => {
        if (process.env.SCREENSHOT_DIR) {
          await page.screenshot({path:path.join(process.env.SCREENSHOT_DIR,name + "-" + width + ".png"),fullPage:true});
        }
      };
      const score = id => page.locator(id).getAttribute("data-mse").then(Number);

      await page.goto(url);
      assert.match(await value("h1"),/Train\. Search\. Play\./);
      await safeWidth();
      await screenshot("ai-labs");
      await open("Open regression lab");
      assert.equal(page.url(), url + "mlp-regression/");
      await fit();
      assert.ok(Math.abs(await score("#score-a")-adam)<1e-11);
      assert.ok(Math.abs(await score("#score-b")-sgd)<1e-11);
      assert.equal(await value("#step-label"),"500 / 500");
      assert.equal(await page.locator("#prediction circle").count(),60);
      assert.equal(await page.locator("#loss path").count(),3);
      await safeWidth();
      await screenshot("mlp-regression");
      await click('[data-preset="activation"]');
      await fit();
      assert.ok(Math.abs(await score("#score-b")-linear)<1e-11);
      await page.selectOption("#steps","1200");
      await page.locator("#run").evaluate(button=>{
        button.click();
        document.querySelector("#stop").click();
      });
      assert.match(await value("#status"),/^Stopped at step /);
      await page.selectOption("#steps","120");
      await click("#run");
      await fit();
      assert.equal(await value("#step-label"),"120 / 120");
      await page.getByRole("link",{name:"Back to all labs"}).click();
      assert.equal(page.url(),url);

      await open("Open search lab");
      assert.equal(page.url(),url + "search/");
      assert.equal(await value("#progress"),"Move 0 / 10");
      await click("#next");
      assert.equal(await value("#progress"),"Move 1 / 10");
      await click('[data-method="sweep"]');
      assert.equal(await value("#progress"),"Move 0 / 12");
      await page.fill("#line","101");
      await page.locator("#form button[type=submit]").click();
      assert.equal(await value("#progress"),"Move 0 / 2");
      await safeWidth();
      await page.getByRole("link",{name:"AI Course Labs"}).click();
      assert.equal(page.url(),url);

      await open("Open game lab");
      assert.equal(page.url(),url + "row-column-game-ai/");
      assert.equal(await value("#turn"),"Your turn");
      await click("#hint");
      assert.match(await value("#notice"),/R1.*\+2/);
      await click('[data-move="r1"]');
      await page.waitForFunction(() => document.querySelector("#turn")?.textContent === "Your turn");
      assert.match(await value("#notice"),/Computer took/);
      await click("#undo");
      assert.match(await value("#left"),/20/);
      await safeWidth();
      await page.getByRole("link",{name:"AI Course Labs"}).click();
      assert.equal(page.url(),url);
      await page.goto(url + "?from=bookmark#timeline");
      await page.waitForURL(url + "search/?from=bookmark#timeline");
      assert.equal(await page.locator("#timeline").count(),1);
      await page.goto(url + "#labs");
      assert.equal(page.url(),url + "#labs");
      assert.deepEqual(errors,[]);
      console.log("Chromium " + browser.version() + ", " + width + "px: home, navigation and all three laboratory interactions passed.");
      await page.close();
    }
  } finally { await browser.close(); }
}

main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>server.close());
