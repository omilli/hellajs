---
title: Import-map @hellajs/core when a browser page loads dom dist
description: A static page importing packages/dom/dist modules must map "@hellajs/core" to "/packages/core/dist/index.js" via an import map and be served from the repo root.
tags: [profiler, dist, importmap, playwright, chrome, perf]
confirmed: 2026-12-12
---
# Why

The dist bundles treat `@hellajs/core` as an external bare specifier — `packages/dom/dist/internal/core.js` re-exports from `"@hellajs/core"`, which no browser can resolve. A scratch profiler page importing dom dist fails with `Failed to resolve module specifier "@hellajs/core"` (or silently times out waiting for the module graph). Core's own dist is self-contained (zero external imports), so mapping the specifier there completes the graph.

# Evidence

`packages/dom/lib/internal/core.ts` re-exports from `"@hellajs/core"`; `scripts/bundle/esbuild-build.ts` (`externalFlags`) marks `peerDependencies` (`@hellajs/core` in `packages/dom/package.json`) external for `bundle.js`, and `buildIndividualModules` transpiles without bundling. `rg -g '*.js' -l 'from "@hellajs/core"' packages/dom/dist/` → `bundle.js`, `internal/core.js`; `rg -g '*.js' -n 'from "[^./]' packages/core/dist/` → no matches (self-contained). Working setup (verified 2026-12-12, Chrome 158.0.8127.107 headless): serve the repo root over http, page head carries `<script type="importmap">{"imports":{"@hellajs/core":"/packages/core/dist/index.js"}}</script>`, module script imports `/packages/dom/dist/index.js` plus the `dist/internal/*.js` modules it needs (same module instances as the barrel, since URLs match); without the import map, Chrome fails with `TypeError: Failed to resolve module specifier "@hellajs/core"`.
