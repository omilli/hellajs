---
title: Pass --silent=false to vp test to print passing-test console output
description: "Under agent shells (std-env isAgent), Vitest 5 auto-selects MinimalReporter with silent=\"passed-only\", hiding passing-test console output; pass --silent=false (or --reporter=default) to ./node_modules/.bin/vp test <file> to print console.log/info/warn/error directly without scratch files or forced failures."
tags: [vitest, testing, probe, console, vp, silent, reporter]
confirmed: 2026-12-15
---
# Why

`vite.config.ts` leaves `test.reporters` and `test.silent` unset. In Vitest 5, `configDefaults` chooses `reporters: [isAgent ? "minimal" : "default", ...]`, so any coding-agent shell where `std-env`'s `isAgent` is true (`AI_AGENT` set, `PATH` matching `\.pi[\\/]agent`, etc.) runs `MinimalReporter` (aliased `"agent"`) rather than `DefaultReporter`. `MinimalReporter.onInit` sets `this.silent = "passed-only"` whenever `silent` was not explicitly provided (`!ctx.config.providedOptions.silent`), causing `BaseReporter.shouldLog` to suppress `onUserConsoleLog` for passing tests and only replay `task.logs` for failed tests via `logFailedTask`.

Without `--silent=false` (or `--reporter=default`), a passing probe test run via `./node_modules/.bin/vp test <file>` prints only the pass summary with zero `stdout |` / `stderr |` blocks, tempting wasted reruns, scratch file writes via `node:fs`, or deliberate assertion failures. Passing `--silent=false` records `providedOptions.silent = true`, bypassing `MinimalReporter`'s `"passed-only"` default while keeping compact output; `--reporter=default` selects `DefaultReporter` (`silent: false`), which prints console output for passing tests by default.

# Evidence

- `vite.config.ts` (`test` block leaves `reporters` and `silent` unset).
- `node_modules/vitest/dist/config.cjs` and `node_modules/vitest/dist/chunks/defaults.B1FCaFfh.js` (`configDefaults`: `reporters: [isAgent ? "minimal" : "default", ...]`, `silent: false`).
- `node_modules/vitest/dist/chunks/cli-api.Bx28WXzL.js` (`MinimalReporter.onInit`: sets `this.silent = "passed-only"` when `this.silent == null && !ctx.config.providedOptions.silent`; `BaseReporter.shouldLog` / `logFailedTask`: suppresses non-failed logs under `"passed-only"` and replays `task.logs` on failure).
- `node_modules/vitest/dist/chunks/index.B8VfM7Mf.js` (`captureProvidedOptions`: records explicit `silent` before `configDefaults` merges).
- `node_modules/std-env/dist/index.mjs` (`isAgent` detection via `AI_AGENT` and agent env/PATH matchers including `\.pi[\\/]agent`).
- Verified 2026-12-12 on Vitest 5.0.4 (`vite-plus` 1.2.0) with a passing scratch test in `packages/dom/tests/` calling `console.log`/`info`/`warn`/`error`:
  - `./node_modules/.bin/vp test <file>` (`isAgent: true`): 1 passed, zero `stdout |` / `stderr |` lines.
  - `./node_modules/.bin/vp test --silent=false <file>` and `./node_modules/.bin/vp test <file> --silent=false`: 1 passed, printed both `stdout |` (`log`/`info`) and `stderr |` (`warn`/`error`).
  - `./node_modules/.bin/vp test <file> --reporter=default`: 1 passed, printed both `stdout |` and `stderr |`.
  - `env -u AI_AGENT PATH=<without .pi/agent> ./node_modules/.bin/vp test <file>` (`isAgent: false`): 1 passed, printed `stdout |`.
  - Failing assert under bare `./node_modules/.bin/vp test <file>` (`isAgent: true`): printed `stdout |` before the failure block.
