const test = require("node:test");
const assert = require("node:assert/strict");
const MarkdownIt = require("markdown-it");
const { validateContent, validateSettings } = require("../lib/content.cjs");

const markdown = new MarkdownIt({ html: false });
const page = (block) => ({ title: "Test", blocks: [block] });
const validate = (block) => validateContent(page(block), markdown, "test");

test("rejects H1 headings and embedded Markdown images", () => {
  assert.throws(() => validate({ type: "text", text: "# Heading" }), /level 2/);
  assert.throws(() => validate({ type: "text", text: "![alt](/uploads/a.png)" }), /image block/);
  assert.doesNotThrow(() => validate({ type: "text", text: "## Heading\n\nText" }));
});

test("requires alt text only for informative images", () => {
  assert.throws(() => validate({ type: "image", image: "/uploads/a.png", decorative: false, alt: "" }), /alternative text/);
  assert.doesNotThrow(() => validate({ type: "image", image: "/uploads/a.png", decorative: true }));
  assert.doesNotThrow(() => validate({ type: "image", image: "/uploads/a.png", decorative: false, alt: "A tree" }));
});

test("validates optional image source and licence URLs", () => {
  assert.doesNotThrow(() => validate({
    type: "image",
    image: "/uploads/a.png",
    decorative: false,
    alt: "A bicycle",
    sourceUrl: "https://commons.wikimedia.org/wiki/File:A.png",
    licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/"
  }));
  assert.throws(() => validate({
    type: "image",
    image: "/uploads/a.png",
    decorative: true,
    sourceUrl: "javascript:alert(1)"
  }), /sourceUrl/);
});

test("rejects unsafe call-to-action links and unknown block types", () => {
  assert.throws(() => validate({ type: "cta", label: "Link", url: "javascript:alert(1)" }), /root-relative/);
  assert.throws(() => validate({ type: "other" }), /unknown block/);
  assert.doesNotThrow(() => validate({ type: "cta", label: "About", url: "/about/" }));
  assert.doesNotThrow(() => validate({ type: "cta", label: "Home", url: "/" }));
});

test("validates the optional contact email", () => {
  const settings = { name: "Site", footer: "Footer", email: "" };
  assert.doesNotThrow(() => validateSettings(settings));
  assert.doesNotThrow(() => validateSettings({ ...settings, email: "hello@example.com" }));
  assert.throws(() => validateSettings({ ...settings, email: "not-an-email" }), /valid contact email/);
});
