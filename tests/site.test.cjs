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

test("stylesheet is bundled, flattened and minified", async () => {
  const directory = path.resolve("src", "assets", "css");
  const sourceSize = fs.readdirSync(directory)
    .filter((name) => name.endsWith(".css"))
    .reduce((size, name) => size + fs.statSync(path.join(directory, name)).size, 0);
  const css = fs.readFileSync(path.join(root, "assets", "css", "site.css"), "utf8");
  assert.doesNotMatch(css, /@import\b/);
  assert.ok(Buffer.byteLength(css) < sourceSize * 0.8, "Bundle should be at least 20% smaller than the source");
  const page = await browser.newPage();
  try {
    await page.goto(origin);
    assert.equal(await page.evaluate(() => {
      function isFlat(rules) {
        return [...rules].every((rule) =>
          rule.type === CSSRule.STYLE_RULE
            ? !rule.cssRules?.length
            : !rule.cssRules || isFlat(rule.cssRules));
      }
      return [...document.styleSheets].every((sheet) => isFlat(sheet.cssRules));
    }), true, "Build should compile nesting instead of relying on browser support");
  } finally {
    await page.close();
  }
});

for (const [route, current] of [["", "Home"], ["about/", "About us"], ["contact/", "Contact"]]) {
  test(`${current} is accessible and works without JavaScript`, async () => {
    const page = await browser.newPage({ javaScriptEnabled: false, viewport: { width: 320, height: 800 } });
    try {
      const response = await page.goto(origin + route);
      assert.equal(response.status(), 200);
      assert.equal(await page.locator("script").count(), 0);
      assert.equal(await page.locator("h1").count(), 1);
      assert.ok(await page.locator("img").count() >= 1);
      assert.equal(await page.locator("figure img").evaluateAll((images) => images.every((image) => image.hasAttribute("alt"))), true);
      assert.equal(await page.locator("h1").evaluate((heading) => getComputedStyle(heading).fontSize !== ""), true);
      assert.equal(await page.locator("h1").evaluate((heading) => heading.previousElementSibling?.classList.contains("eyebrow")), true);
      const headingLevels = await page.locator("main h1, main h2").evaluateAll((headings) =>
        headings.map((heading) => Number(heading.tagName.slice(1))));
      assert.equal(headingLevels[0], 1);
      assert.equal(headingLevels.slice(1).every((level) => level === 2), true);
      assert.equal((await page.locator('nav [aria-current="page"]').textContent()).trim(), current);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      await page.keyboard.press("Tab");
      assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), "Skip to main content");
      const css = await page.locator('link[rel="stylesheet"]').getAttribute("href");
      assert.ok(css.startsWith(prefix));
      assert.equal((await page.request.get(new URL(css, origin).href)).status(), 200);
      for (const viewport of [{ width: 380, height: 800 }, { width: 700, height: 900 }, { width: 1280, height: 900 }]) {
        await page.setViewportSize(viewport);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        assert.equal(await page.locator("nav").evaluate((nav) => nav.getBoundingClientRect().width <= nav.parentElement.getBoundingClientRect().width), true);
      }
      for (const viewport of [{ width: 375, height: 812 }, { width: 768, height: 900 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(viewport);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
      }
      assert.equal(await page.locator(".image-credit").count(), 1);
      assert.equal(await page.locator(".image-credit").evaluate((disclosure) => disclosure.open), false);
      assert.equal(await page.locator(".image-credit summary").evaluate((summary) => summary.getBoundingClientRect().height >= 44), true);
      const creditLinks = page.locator(".image-credit a");
      assert.equal(await creditLinks.count(), 2);
      assert.match(await creditLinks.nth(0).getAttribute("href"), /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.equal(await page.locator(".image-credit a").nth(1).getAttribute("href"), "https://creativecommons.org/licenses/by-sa/4.0/");
      if (!route) {
        assert.equal(await page.locator(".home-body ul li").count(), 3);
        assert.equal(await page.locator(".home-body ul").evaluate((list) => {
          const section = list.closest(".home-body");
          return Math.abs(list.parentElement.getBoundingClientRect().width - section.getBoundingClientRect().width) <= 1;
        }), true, "Ride-category block should not inherit the lead paragraph width limit");
        assert.equal(await page.locator(".home-body ul").evaluate((list) => {
          const sectionWidth = list.parentElement.getBoundingClientRect().width;
          return Math.abs(list.getBoundingClientRect().width - sectionWidth) <= 1;
        }), true, "Ride rows should use the full content section width");
        assert.equal(await page.locator(".home-body ul").evaluate((list) => {
          const block = list.parentElement;
          const left = list.getBoundingClientRect().left;
          return [...block.children].every((element) =>
            Math.abs(element.getBoundingClientRect().left - left) <= 1);
        }), true, "Ride section heading, paragraphs and rows should share a left edge");
      }
      if (route === "contact/") {
        assert.equal(await page.locator(".contact-intro").evaluate((intro) => {
          const lead = intro.querySelector(".page-lead").getBoundingClientRect();
          const action = intro.querySelector(".contact-action").getBoundingClientRect();
          return action.left >= lead.right &&
            Math.min(lead.bottom, action.bottom) > Math.max(lead.top, action.top);
        }), true, "Contact introduction and email card should share a desktop row");
        assert.equal(await page.locator(".contact-action a").getAttribute("href"), "mailto:two-tyred@example.com");
        assert.match(await page.locator(".contact-action").textContent(), /two working days/);
        assert.equal(await page.locator(".contact-action").evaluate((action) => {
          const button = action.querySelector("a").getBoundingClientRect();
          const note = action.lastElementChild.getBoundingClientRect();
          return note.top >= button.bottom &&
            Math.abs(note.left - button.left) <= 1 &&
            Math.abs(note.width - button.width) <= 1;
        }), true, "Email button should fill the card content width and align with the reply note");
      }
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
