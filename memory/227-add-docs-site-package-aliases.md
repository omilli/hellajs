---
title: "Add docs-site package aliases to four surfaces: tsconfig paths, astro.config, PACKAGE_DOC_IMPORT_RE, and ALIAS_DIRS"
description: "A new docs-site package alias (@pkg/*) resolves via docs/tsconfig.json paths (not astro.config.mjs glob aliases) and must also be added to PACKAGE_DOC_IMPORT_RE and ALIAS_DIRS in scripts/doc-structure/."
tags: [docs-site, alias, tsconfig-paths, astro, vite, doc-structure, frontmatter]
confirmed: 2026-12-12
---
# Why

`@pkg/*` wrapper imports on the docs site span four parallel surfaces across `docs/` and `scripts/doc-structure/`:

1. `docs/tsconfig.json` (`compilerOptions.paths`) — the sole live resolver for `@pkg/*` wrapper imports in Astro dev and build. Vite 8 defaults `resolve.tsconfigPaths` to `false`, but Astro 7 enables `resolve: { tsconfigPaths: true }` (`create-vite.js`, `createMinimalViteDevServer.js`) plus its `astro:tsconfig-alias` fallback plugin (`vite-plugin-config-alias/index.js`), which compiles `compilerOptions.paths` `*` wildcards into RegExps for `.mdx`/`.astro` importers that Vite's native `tsconfigPaths` skips.
2. `docs/astro.config.mjs` (`vite.resolve.alias`) — kept in sync per `docs/AGENTS.md`, but its `'@pkg/*': '../packages/<pkg>/docs/*'` entries do not resolve `@pkg/...` imports on their own. Vite's `@rollup/plugin-alias` string matcher (`matches$1`) matches exact or slash-prefixed strings (`importee === pattern || importee.startsWith(pattern + "/")`) with no `*` wildcard expansion, so updating only `astro.config.mjs` and `docs/src/nav.ts` leaves every wrapper page failing module resolution.
3. `scripts/doc-structure/markdown.ts` (`PACKAGE_DOC_IMPORT_RE`) — closed alternation regex of recognized alias prefixes (`core|css|dom|headless|resource|router|store|ssr|ui|examples`), read by both `checkAnchors()` (`check-anchors.ts`) and `checkWrappers()` (`check-wrappers.ts`). Omitting a new scope from `PACKAGE_DOC_IMPORT_RE` does not crash `vp run lint:structure` — `imp` simply returns `null`, so `checkAnchors()` silently skips the imported package doc's headings (causing `#anchor` links into those headings to fail) and `checkWrappers()` classifies the wrapper as a site-authored page (`isWrapper = false`), bypassing the wrapper zero-content rule.
4. `scripts/doc-structure/check-anchors.ts` (`ALIAS_DIRS`) — maps each prefix captured by `PACKAGE_DOC_IMPORT_RE` to its repo-relative directory (`packages/<pkg>/docs`). Adding a scope to `PACKAGE_DOC_IMPORT_RE` without a matching `ALIAS_DIRS` entry passes `undefined` into `path.join(projectRoot, ALIAS_DIRS[imp[1]!]!, imp[2]!)` and crashes `vp run lint:structure`.

Separately, an unquoted `: ` inside a wrapper `.mdx` YAML frontmatter scalar (such as `description:`) breaks Astro 7's `yaml` parser (`@astrojs/internal-helpers/dist/yaml.js` via `frontmatter.js`), throwing `YAMLParseError: Nested mappings are not allowed in compact mappings` — quote any frontmatter scalar containing `: `.

# Evidence

- Alias surfaces verified in source: `docs/tsconfig.json` (`compilerOptions.paths`), `docs/astro.config.mjs` (`vite.resolve.alias`), `scripts/doc-structure/markdown.ts` (`PACKAGE_DOC_IMPORT_RE`), `scripts/doc-structure/check-anchors.ts` (`ALIAS_DIRS`, `checkAnchors`), and `scripts/doc-structure/check-wrappers.ts` (`checkWrappers`).
- Astro 7.4.13 / Vite 8.3.8 internals: `docs/node_modules/astro/dist/core/create-vite.js` (`resolve: { tsconfigPaths: true }`), `docs/node_modules/astro/dist/core/createMinimalViteDevServer.js`, `docs/node_modules/astro/dist/vite-plugin-config-alias/index.js` (`getConfigAlias`, `astro:tsconfig-alias`), and `docs/node_modules/vite/dist/node/chunks/node.js` (`tsconfigPaths: false` default, `@rollup/plugin-alias` `matches$1`).
- Live Vite 8.3.8 `createServer` `pluginContainer.resolveId("@core/index.mdx", ...)` probe: `{ tsconfigPaths: false, alias: { "@core/*": "../packages/core/docs/*" } }` returned `null`; `{ tsconfigPaths: true, alias: {} }` resolved `packages/core/docs/index.mdx` from a `.ts` importer (and returned `null` from a `.mdx` importer without Astro's `astro:tsconfig-alias`); `{ tsconfigPaths: false, alias: { "@core": path.resolve("./packages/core/docs") } }` resolved `packages/core/docs/index.mdx`.
- `./node_modules/.bin/vp run lint:structure` passed (`308 mdx files, 8 checks`).
- Live `docs/node_modules/@astrojs/internal-helpers/dist/frontmatter.js` `parseFrontmatter("---\ndescription: foo: bar\n---\n")` threw `YAMLParseError: Nested mappings are not allowed in compact mappings` (`js-yaml` is not installed in `docs/node_modules`).
