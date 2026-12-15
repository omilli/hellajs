---
title: Size-gate a pure move on dist/bundle.js or summed modules, never one per-entry dist file
description: "`packages/<pkg>/dist/<entry>.js` files are per-module (esbuild does not inline `lib/internal/*` into them — `dist/index.js` is a ~1 KB re-export shim), so moving code between lib modules shifts bytes out of one dist file into a new one; only `dist/bundle.js` inlines, so a 'same bundle content' gate compares bundle.js before and after, or sums the affected modules."
tags: [bundle, dist, size-gate, dod, esbuild, move, refactor, verification]
confirmed: 2026-12-15
---
# Why

A size gate pinned to one per-entry file ("`dist/runtime.js` within ±3 % of its old size") is unsatisfiable for any pure move: the moved code must leave that file. Read literally it parses as an implementation mismatch and sends the worker hunting for fat that does not exist.

# Evidence

2026-12-15, component worktree on `v2` `768e41b8`. Moving 161 lines (the template parse helpers) from `packages/dom/lib/runtime.ts` into a new `packages/dom/lib/internal/parse.ts`: `dist/runtime.js` 9,704 → 6,798 bytes and a new `dist/internal/parse.js` of 3,092 bytes (sum 9,890, +1.92 %); `dist/bundle.js` 79,466 bytes before and after; `dist/index.js` 1,040 bytes throughout. The pre-move tree was rebuilt for the comparison by restoring its sources from `git show HEAD:<file>` plus the two comment edits known to differ; its `runtime.js` reproduced 9,704 exactly, which validated the reconstruction. Sources were then restored and checked with `sha256sum -c`.

# Ritual

For a move or refactor size gate, measure `dist/bundle.js` (or sum the touched modules) against a rebuilt pre-change tree. Rebuild the counterfactual from sources; never hand-edit `dist/`.
