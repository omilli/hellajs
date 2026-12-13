---
title: Re-measure bundle baselines from the live tree before trusting a plan's recorded numbers
description: A recorded byte baseline can be stale against HEAD — stash working changes, rebuild dependency dists plus the target bundle, measure, and pop before writing or judging a size gate.
tags: [bundle-size, baselines, verification, git-stash]
confirmed: 2026-12-12
---
# Why

Size gates are deltas off a recorded byte count; if an upstream refactor landed after the measurement, the gate is unreachable and effort goes to hunting non-existent fat. Because `packages/*/dist/` is gitignored and survives `git stash` and checkouts (`scripts/bench/build.ts`), reproducing the HEAD baseline requires rebuilding package dists (`vp run bundle`) before rebuilding any downstream bundle such as `examples/bench` (`npm run bundle`, unminified `dist/main.js`). Diffing old vs new builds exposes intervening refactors cheaply, with artifact-specific cues: `packages/<pkg>/dist/bundle.js` (esbuild `--bundle --format=esm`, `scripts/bundle/esbuild-build.ts`) carries `// packages/...` section headers and column-0 functions (`rg -o '^function \w+'`), whereas `examples/bench/dist/main.js` (Rollup `format: "iife"` over per-module `dist/*.js`, `examples/bench/rollup.config.js`) omits `// packages/...` headers and indents top-level functions two spaces (`rg -o '^\s{2}function \w+'`).

# Evidence

- `scripts/bundle/esbuild-build.ts` (`buildWithEsbuild` vs `buildIndividualModules`), `examples/bench/rollup.config.js` (`format: "iife"`, unminified unless `process.env.production`), `scripts/bench/build.ts` (`buildAndStage` runs root `npm run bundle` before `examples/bench`), and `.agents/skills/plan/SKILL.md` (numeric DoD thresholds sum levers against a measured baseline).
- `packages/dom/dist/bundle.js`: 30 `^// packages/` headers, 117 `^function \w+` declarations, 0 `^\s{2}function \w+` matches; fresh `(cd examples/bench && ./node_modules/.bin/rollup -c)` emits 57,165 bytes in `examples/bench/dist/main.js` with 0 `// packages/` matches and 82 `^\s{2}function \w+` declarations.
- Commit `6a49f6a5` (`refactor(dom): clean subtrees via dirty-children overlay and observer skip`) added `dirtyChildren`/`registeredIn` to `clean` (`packages/dom/lib/internal/cleanup.ts`) and `registerOverlay` (`packages/dom/lib/internal/state.ts`), shifting the unminified bench bundle from 58,727 to 62,295 bytes before later refactors moved it to 57,165 — stash-build-measure-pop reproduced the live HEAD baseline.
