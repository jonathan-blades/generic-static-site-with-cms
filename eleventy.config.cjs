const fs = require("node:fs");
const path = require("node:path");
const MarkdownIt = require("markdown-it");
const { bundleAsync, Features } = require("lightningcss");
const { validateContent, validateSettings } = require("./lib/content.cjs");

module.exports = function (eleventyConfig) {
  const pathPrefix = process.env.SITE_BASE_PATH || "/";
  if (!/^\/(?:[a-zA-Z0-9_-]+\/)*$/.test(pathPrefix)) {
    throw new Error("SITE_BASE_PATH must start and end with / and contain only URL path segments.");
  }

  const markdown = new MarkdownIt({ html: false });
  const defaultLink = markdown.renderer.rules.link_open ||
    ((tokens, index, options, env, renderer) => renderer.renderToken(tokens, index, options));
  markdown.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
    const href = tokens[index].attrGet("href");
    if (href && href.startsWith("/") && !href.startsWith("//")) {
      tokens[index].attrSet("href", pathPrefix + href.slice(1));
    }
    return defaultLink(tokens, index, options, env, renderer);
  };

  eleventyConfig.on("eleventy.before", () => {
    validateSettings(JSON.parse(fs.readFileSync("src/_data/site.json", "utf8")));
    for (const name of ["home", "about", "contact"]) {
      const page = JSON.parse(fs.readFileSync(`src/_data/sitepages/${name}.json`, "utf8"));
      validateContent(page, markdown, name);
    }
  });
  eleventyConfig.addFilter("markdownBlock", (value) => markdown.render(value));
  eleventyConfig.addTemplateFormats("css");
  eleventyConfig.addWatchTarget("src/assets/css/");
  eleventyConfig.addExtension("css", {
    outputFileExtension: "css",
    compile: async function (_inputContent, inputPath) {
      if (path.resolve(inputPath) !== path.resolve("src/assets/css/site.css")) return;

      const dependencies = new Set();
      const { code } = await bundleAsync({
        filename: inputPath,
        minify: true,
        targets: { chrome: 109 << 16, firefox: 115 << 16, safari: (16 << 16) | (4 << 8) },
        include: Features.Nesting,
        resolver: {
          read(filename) {
            dependencies.add(filename);
            return fs.readFileSync(filename, "utf8");
          },
        },
      });
      this.addDependencies(inputPath, [...dependencies]);
      return () => code.toString();
    },
  });
  eleventyConfig.addPassthroughCopy({ "src/admin": "admin" });
  eleventyConfig.addPassthroughCopy({ "src/uploads": "uploads" });

  return {
    dir: { input: "src", output: "_site", includes: "_includes" },
    pathPrefix,
    templateFormats: ["liquid"],
  };
};
