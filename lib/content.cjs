function validateContent(page, markdown, name) {
  const fail = (message) => { throw new Error(`${name}: ${message}`); };
  if (typeof page.title !== "string" || !page.title.trim()) fail("A page title is required.");
  if (!Array.isArray(page.blocks)) fail("Blocks must be a list.");

  for (const [index, block] of page.blocks.entries()) {
    const label = `block ${index + 1}`;
    if (block.type === "text") {
      if (typeof block.text !== "string" || !block.text.trim()) fail(`${label} needs text.`);
      const tokens = markdown.parse(block.text, {});
      if (tokens.some((token) => token.type === "heading_open" && token.tag === "h1")) {
        fail(`${label}: use headings starting at level 2.`);
      }
      if (tokens.some((token) => token.children?.some((child) => child.type === "image"))) {
        fail(`${label}: use an image block instead of a Markdown image.`);
      }
    } else if (block.type === "image") {
      if (typeof block.image !== "string" || !/^\/uploads\/[^?#]+$/i.test(block.image)) {
        fail(`${label}: select an image from the uploads folder.`);
      }
      if (typeof block.decorative !== "boolean") fail(`${label}: specify whether the image is decorative.`);
      if (!block.decorative && (typeof block.alt !== "string" || !block.alt.trim())) {
        fail(`${label}: informative images require alternative text.`);
      }
      for (const field of ["sourceUrl", "licenseUrl"]) {
        if (block[field] !== undefined && (typeof block[field] !== "string" || !/^https?:\/\/\S+$/i.test(block[field]))) {
          fail(`${label}: ${field} must be an HTTP or HTTPS URL.`);
        }
      }
    } else if (block.type === "cta") {
      if (typeof block.label !== "string" || !block.label.trim()) fail(`${label}: link text is required.`);
      if (typeof block.url !== "string" || !/^(?:\/(?!\/)\S*|#\S+|https?:\/\/\S+|mailto:\S+|tel:\S+)$/i.test(block.url)) {
        fail(`${label}: use a root-relative, HTTPS, HTTP, email, telephone, or fragment link.`);
      }
    } else {
      fail(`${label}: unknown block type.`);
    }
  }
}

function validateSettings(settings) {
  for (const key of ["name", "footer"]) {
    if (typeof settings[key] !== "string" || !settings[key].trim()) {
      throw new Error(`site settings: ${key} is required.`);
    }
  }
  if (typeof settings.email !== "string" ||
      (settings.email && !/^[^\s@?&#/]+@[^\s@?&#/]+\.[^\s@?&#/]+$/.test(settings.email))) {
    throw new Error("site settings: enter a valid contact email address or leave it empty.");
  }
}

module.exports = { validateContent, validateSettings };
