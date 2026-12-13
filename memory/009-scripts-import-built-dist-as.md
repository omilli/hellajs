---
title: Scripts import built dist as .js but sibling utils as .ts under strip-types node
description: "Under `node ./scripts/*.ts` (strip-types), imports of built workspace output must keep the `.js` extension (`../packages/ui/dist/index.js`) while sibling script utils use source `.ts` (`./utils/index.ts`) — a blanket .js-to-.ts import rewrite breaks every dist import."
tags: [scripts, imports, strip-types, dist, node, docs-ui]
confirmed: 2026-12-12
---
# Why

Scripts run as raw TypeScript source, so relative imports resolve against real files: `scripts/utils/` ships only `.ts` (correct to import as `.ts`), while `packages/*/dist/` is built esbuild output whose files are `.js` — `dist/index.ts` does not exist, and ESM resolution under node is exact-extension, so `vp run docs-ui` dies with `ERR_MODULE_NOT_FOUND` before doing anything. Bun papered over uniform `.js` specifiers (it resolves `.js` to `.ts`); node does not.

# Evidence

- `package.json` runs scripts under strip-types Node (`"docs-ui": "node ./scripts/docs-ui.ts"`; `.node-version` pins `26.5.0`).
- `scripts/docs-ui.ts` imports `addComponent` and `loadRegistry` from `../packages/ui/dist/index.js` alongside helpers from `./utils/index.ts` (whereas `scripts/bundle/registry.ts` imports workspace source `../../packages/ui/lib/internal/transform.ts` as `.ts`).
- `scripts/utils/` contains only `.ts` files (`index.ts` barrel and helpers); `packages/ui/dist/` is esbuild output (`scripts/bundle/esbuild-build.ts`) containing `index.js` and no `.ts` files.
- Under Node `v26.5.0`: `node --input-type=module -e 'await import("./scripts/docs-ui.ts")'` exits 0, while importing `./packages/ui/dist/index.ts` or `./scripts/utils/index.js` fails with `ERR_MODULE_NOT_FOUND`; `guides/scripts.md` requires `.ts` on script-to-script relative imports, so a blanket `.js`-to-`.ts` sweep over `scripts/` breaks built `dist/` imports.
