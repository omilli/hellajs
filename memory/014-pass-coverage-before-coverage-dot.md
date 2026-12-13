---
title: Pass --coverage before --coverage dot flags to vp test
description: Nested flags like --coverage.include appearing before --coverage on the vp test command line are silently ignored — the run stays green and renders a repo-wide table.
tags: [discovery, vite-plus, vitest, coverage, cli]
confirmed: 2026-12-12
---
# Why

Vitest's CLI parser (`cac` + `mri`) applies flags in command-line order, and bare `--coverage` runs `transformNestedBoolean(true)` to assign `options.coverage = { enabled: true }` wholesale. Any `--coverage.*` flag placed before `--coverage` (`--coverage.include=...`, `--coverage.exclude=...`, `--coverage.reporter=...`) parses without error and is then overwritten when `--coverage` executes. Instrumentation falls back to the default include set, so a scoped run quietly reports every workspace it touched (sibling packages near 0%, `bundle.js` rows, shared test helpers) with `All files` as a repo-wide total, and the process still exits 0. There is no warning — the only symptom is table scope, which is easy to misread as untested code.

# Evidence

Probes against `./node_modules/.bin/vp test` (`vite-plus` 1.2.0 / `vitest` 5.0.4) on `packages/core/tests` with `--coverage.include=packages/core/dist/*.js`, `--coverage.include=packages/core/dist/internal/*.js`, excludes for `bundle.js` and `*.min.js`, and trailing `--coverage.reporter=text --coverage.reportOnFailure`: `--coverage` first → table scoped to core's `dist` and `dist/internal` rows (`All files` 98.71% Stmts), exit 0; identical flags with `--coverage` moved after the includes/excludes → `packages/core/dist/bundle.js` row plus `css`/`dom`/`headless`/`resource`/`router` sibling rows and `utils/test-helpers.js` (`All files` 10.77% Stmts, repo-wide), still exit 0. Confirmed in `vitest`'s `parseCLI` (`setDotProp` + `transformNestedBoolean` in `node_modules/vitest/dist/chunks/cac.*.js`): bare `--coverage` after `--coverage.include` drops `include` (and `--coverage` last also drops `reporter`), whereas `--coverage` first (or `--coverage.enabled`) preserves all nested keys. `scripts/coverage.ts` `runTests` orders the args `"--coverage"`, `...coverageFlags`, `"--coverage.reporter=text"`, `"--coverage.reportOnFailure"`.
