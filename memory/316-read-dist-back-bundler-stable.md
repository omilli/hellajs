---
title: "Read the dist back with a bundler-stable token: per-module dist rewrites !== undefined to !== void 0"
description: "Choose a Discrimination readback token that survives the bundler; a source literal containing `undefined` never appears in `dist/*.js`, so its count is 0 before and after the run and proves nothing."
tags: [testing, discrimination, dist, bundle, readback, ssr]
confirmed: 2026-12-21
---
# Why

The Discrimination rule (`guides/tests.md` §Test Coverage) reads the bundle under test back as pre-fix: `rg -c '<new token>' dist/<file>.js` must be 0 before and after the pre-fix run. The per-module dist files are bundler output, not source copies: `!== undefined` is emitted as `!== void 0`, and other source literals may be normalized the same way. A token copied verbatim from the new source condition therefore never matches, so the count reads 0 pre-fix AND post-fix; the "0 before and after" check passes vacuously and a green run proves nothing about which dist ran. A vacuous readback is worse than none: it ticks a DoD it never verified.

# Evidence

2026-12-21, `packages/ssr` (`node ./scripts/bundle.ts ssr --quiet`): source `if (head.styles !== undefined)` built to `packages/ssr/dist/internal/head.js` as `if (head.styles !== void 0) {`; after the fix the same line read `if (head.styles !== void 0 && head.styles.length > 0) {`. `rg -c 'head\.styles !== undefined' packages/ssr/dist/internal/head.js` returned no match in both builds; `rg -c 'head\.styles\.length > 0' packages/ssr/dist/internal/head.js` returned no match pre-fix and `1` post-fix. Pick the token by reading the dist line first (`rg -n '<subject>\.' dist/<file>.js`), never from the source text.
