const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const { test, after, before } = require("node:test");
const { chromium } = require("playwright");
const AxeBuilder = require("@axe-core/playwright").default;

const root = path.resolve("_site");
const prefix = process.env.SITE_BASE_PATH || "/";
let server;
let browser;
let origin;

before(async () => {
  server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://localhost");
    if (!url.pathname.startsWith(prefix)) {
      response.writeHead(404).end();
      return;
    }
    const relative = url.pathname.slice(prefix.length);
    const file = path.resolve(root, relative || "index.html");
    const resolved = fs.existsSync(file) && fs.statSync(file).isDirectory() ? path.join(file, "index.html") : file;
    if (!resolved.startsWith(root + path.sep) || !fs.existsSync(resolved)) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader("Content-Type", resolved.endsWith(".css") ? "text/css" : "text/html");
    fs.createReadStream(resolved).pipe(response);
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}${prefix}`;
  browser = await chromium.launch();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

for (const [route, current] of [["", "Home"], ["about/", "About us"], ["contact/", "Contact"]]) {
  test(`${current} is accessible and works without JavaScript`, async () => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    try {
      const response = await page.goto(origin + route);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator("script").count(), 0);
      assert.equal(await page.locator("h1").count(), 1);
      assert.equal((await page.locator('nav [aria-current="page"]').textContent()).trim(), current);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Skip to main content");
      const css = await page.locator('link[rel="stylesheet"]').getAttribute("href");
      assert.ok(css.startsWith(prefix));
      assert.equal((await page.request.get(new URL(css, origin).href)).status(), 200);
      if (!route) {
        assert.equal(await page.locator("h1").evaluate((heading) => {
          heading.textContent = "AnEspeciallyLongBicycleWheelTitleWithoutSpaces";
          return heading.scrollWidth <= heading.clientWidth;
        }), true);
        await page.locator("nav").getByRole("link", { name: "About us" }).click();
        assert.equal(page.url(), origin + "about/");
      }
      const auditContext = await browser.newContext({ viewport: { width: 320, height: 800 } });
      let results;
      try {
        const auditPage = await auditContext.newPage();
        await auditPage.goto(origin + route);
        results = await new AxeBuilder({ page: auditPage }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      } finally {
        await auditContext.close();
      }
      assert.deepEqual(results.violations, []);
    } finally {
      await page.close();
    }
  });
}
