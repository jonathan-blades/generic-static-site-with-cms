# Two Tyred

A small Eleventy site for Two Tyred, a fictional bicycle wheel company, with Liquid layouts and a Sveltia CMS editorial workflow. The public pages do not ship JavaScript; the separate CMS does. Home, About and Contact are fixed pages with editable, reorderable content blocks.

## Local development

Use Node.js 22 and [Corepack](https://nodejs.org/api/corepack.html) with the Yarn version in `package.json`:

```sh
corepack enable
yarn install --immutable
yarn dev
```

Open the address printed by Eleventy. For the local CMS, open `/admin/` in a Chromium-based browser, select **Work with Local Repository**, and choose the repository root. Local changes are not automatically submitted for review. The CMS JavaScript and other assets are loaded from external CDNs.

```sh
yarn build
yarn playwright install chromium
yarn test
```

The test command validates content, builds the site and runs keyboard, responsive and axe accessibility checks on all three pages. It requires a Playwright Chromium installation. On Linux, `yarn playwright install --with-deps chromium` also installs browser system dependencies. Automated checks do not establish WCAG conformance: review the site with keyboard and screen readers, and assess the third-party CMS separately.

The default site root is `/`. For a deployment under a subpath, set `SITE_BASE_PATH` to a leading- and trailing-slash path such as `/example/` before building. Serve the resulting `_site` directory at that path. Cloudflare Pages deployments normally use `/`; the admin Access path must also include any configured prefix.

## Styles

`src/assets/css/site.css` is the stylesheet entry point. It imports the base, component, page, responsive and reduced-motion modules in cascade order. Edit the modules rather than generated files in `_site`. Follow `prose.css` for nesting style: omit `&` for descendant selectors, retain it for attached states/pseudo-elements and direct-child selectors (`&> ...`), and place each selector in a list on its own line. Avoid nesting selector lists with different specificity, which can change the cascade.

Both `yarn build` and `yarn dev` use Lightning CSS to bundle imports, compile nesting, apply browser compatibility transforms and minify one output file at `/assets/css/site.css`. There are no browser-side CSS imports. Imported stylesheet changes trigger Eleventy rebuilds, including incremental builds; no separate CSS watcher is required.

The browser baseline is Chrome/Edge 109+, Firefox 115+, and Safari/iOS 16.4+. Compilation does not polyfill unsupported selectors such as `:has()`. Responsive overrides remain in `responsive.css`, after component and page styles, to preserve their original cascade; reduced-motion overrides are imported last.

## Content

In the CMS, **Pages** contains the three fixed pages and **Site settings** contains the site name, footer and contact email. The email link appears once an email address is set. The Two Tyred brand and copy are fictional; check all content and contact details before publishing. The content is stored as JSON so the CMS can manage typed block lists; text blocks contain Markdown.

Each page can contain:

- **Markdown text:** headings must start at level two; the page title is the H1. Use descriptive link text. Raw HTML is displayed as text, not rendered. Add images using image blocks, not Markdown.
- **Image:** choose an image in the repository uploads folder. Provide meaningful alternative text, or explicitly mark the image decorative. Captions are optional.
- **Call to action:** provide descriptive link text and a root-relative path, fragment, HTTP(S), `mailto:` or `tel:` URL.

The build fails for unsupported blocks, H1 headings or Markdown images in text blocks, and informative images without alternative text. These checks occur during the build, not necessarily when saving a CMS draft. Changes must pass the pull-request checks before merging. Editors should also check heading order and whether link and alt text make sense in context.

Uploads are stored under `src/uploads`; keep them reasonably sized because they are committed to Git. In editorial workflow, upload images while editing an entry so they are included in its pull request; the standalone asset library cannot write directly to a protected branch.

## GitHub review and sign-in

The CMS configuration targets `jonathan-blades/generic-static-site-with-cms` and the `main` branch. Change both in `src/admin/config.yml` when reusing the scaffold. GitHub users need repository write access and an individual fine-grained personal access token for this repository with **Contents: read and write** and **Pull requests: read and write**. Never commit tokens. See [Sveltia's GitHub backend guide](https://sveltiacms.app/docs/backends/github) and [editorial workflow requirements](https://sveltiacms.app/docs/workflows/editorial#requirements).

An administrator must configure protection or a ruleset for `main`:

1. Require a pull request and at least one approval from someone other than the author. Restrict bypass, including administrators where supported.
2. Require the **Build and accessibility** status check to pass before merging; enable GitHub Actions for the repository.
3. Ensure editors cannot push directly to `main`. Enable the CMS editorial workflow for all content and settings, as configured here.

Editors save drafts in the CMS, send them for review, and publish only after approval and passing checks. Publishing merges the pull request; the production deployment follows. Branch protection, not the CMS's review stages alone, enforces approval. Repository plan and permissions may affect available protection settings.

## Cloudflare Pages and Access setup

These account-side steps are **not provisioned by this repository**. Do not publish sensitive drafts until access protections have been configured and tested.

1. Connect the GitHub repository to a Cloudflare Pages project. Set `main` as the production branch; enable preview builds for pull requests from this repository. Forked pull requests do not receive Pages previews.
2. Select the v3 build image. Set `NODE_VERSION` to `22`, `YARN_VERSION` to `4.11.0`, and `SKIP_DEPENDENCY_INSTALL` to `1` for both production and preview. Set the build command to `yarn install --immutable && yarn build`, and the build output directory to `_site`.
3. Before allowing non-production deployments, enable the project's [preview deployment Access policy](https://developers.cloudflare.com/pages/configuration/preview-deployments/#customize-preview-deployments-access). In Cloudflare Zero Trust, configure one-time email PIN authentication and an explicit reviewer email allowlist. Protect every preview hostname, including hash URLs and branch aliases; protect any custom preview domains separately.
4. Protect production `/admin/` with a separate Cloudflare Access application and an editor email allowlist, without protecting public pages. Cover `/admin`, `/admin/` and all files beneath it on **every** production hostname, including the default `pages.dev` hostname and any custom domain. Follow Cloudflare's [Pages Access guidance](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain); if your account cannot enforce the path policy on every hostname, do not expose the CMS until the alternate hostname is secured or disabled.
5. Test from a private browser without a Cloudflare session: public production pages must load, while production admin paths and every preview URL must require authentication. Then test that an allowed editor can sign in to Access, use their GitHub token in the CMS, create a draft, obtain a protected preview, and submit a pull request. Confirm another reviewer must approve it and the required check passes before merging.

Cloudflare Access is an additional gate, not a replacement for GitHub permissions or tokens. Its allowlists, policies and any custom domains must be maintained in the Cloudflare account. CMS requests still depend on the Sveltia CDN and GitHub.
