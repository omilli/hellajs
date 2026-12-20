---
title: Enable coverage explicitly to emit json or lcov reports via vp test
description: "vp test forwards --coverage.reporter=json/lcov and --coverage.reportsDirectory when coverage is enabled via a leading --coverage or --coverage.enabled; omitting both leaves coverage.enabled false and writes no report files."
tags: [discovery, vp, vitest, coverage, reporter, debugging]
confirmed: 2026-12-20
---
# Why

`vite.config.ts` sets no `test.coverage` config, and `vp test` (`vite-plus@1.2.0` / `vitest@5.0.4`) does not pin or drop `--coverage.reporter` or `--coverage.reportsDirectory`. Coverage defaults to `enabled: false` (`coverageConfigDefaults`), so passing `--coverage.reporter=json --coverage.reportsDirectory=<dir>` without enabling coverage runs the suite with coverage off and exits 0 without creating `<dir>` or writing any report.

Bare `--coverage` invokes `transformNestedBoolean(true)` and overwrites `options.coverage` wholesale, so bare `--coverage` must precede all `--coverage.*` flags; `--coverage.enabled` sets only the nested boolean and works in any position.

When `vp run coverage <pkg>` reports `<100%` Functions or Branches with `100%` Lines (a function gap shows no line numbers in the `text` table; a branch gap lists its lines without naming the arm), emit a machine-readable JSON report into a gitignored subdirectory under `coverage/` (never `/tmp/`, and delete the directory afterward; Vitest's default `coverage.clean: true` wipes `reportsDirectory` on each run):

```sh
./node_modules/.bin/vp test <test-file> \
  --coverage \
  --coverage.include='packages/<pkg>/dist/<file>.js' \
  --coverage.reporter=json \
  --coverage.reportsDirectory=coverage/<probe>
```

Inspect `coverage/<probe>/coverage-final.json` (`fnMap`/`f` for 0-hit functions, `branchMap`/`b` for 0-hit branches) instead of guessing from `dist/*.js`.

When the suite contains GC-canary tests (`gc?.()`), prefix the command with `NODE_OPTIONS=--expose-gc` and add `--coverage.reportOnFailure`: the coverage gate runs with `--expose-gc`, so a bare probe throws `ReferenceError: gc is not defined` in the canary, exits 1, and (without `reportOnFailure`) writes no report.

A frequent dist function-coverage gap in compiled JSX components is rest-attribute spread forwarding: `plugins/compiler/src/builders/imperative.mjs` (`walkNode`, `SpreadElement`) compiles every `{...attrs}` spread into `Object.keys(attrs).forEach((k) => _hellaProp(anchor, k, attrs[k]))`. That `.forEach` arrow is a distinct `fnMap` entry that records `0` hits when every test invokes the component with an empty rest-attr object (even while lines and branches are 100%); passing at least one forwarded attribute in an existing test exercises the callback.

# Evidence

- `vite.config.ts`: `test` block configures no `coverage` options; `lint.ignorePatterns` excludes `**/coverage/**`, and `.gitignore` ignores `coverage` (repo-wide `./node_modules/.bin/vp fmt --check` exits 0 while a probe report exists under `coverage/`).
- `node_modules/vitest/dist/chunks/defaults.B1FCaFfh.js` (`coverageConfigDefaults`: `enabled: false`, `clean: true`, `reportsDirectory: "./coverage"`), `node_modules/vitest/dist/chunks/cac.DTXWs6Ni.js` (`transformNestedBoolean`, `cliOptionsConfig.coverage`), and `scripts/coverage.ts` (`runTests` passes `--coverage` before `--coverage.include`, `--coverage.exclude`, `--coverage.reporter=text`, `--coverage.reportOnFailure`).
- `plugins/compiler/src/builders/imperative.mjs` (`walkNode` `SpreadElement` emission) and `packages/headless/dist/avatar.js` (`Object.keys(attrs).forEach((k) => _hellaProp(_hellaRoot, k, attrs[k]))` in `Root`, `Image`, and `Fallback`).
- Verified 2026-12-13 against `./node_modules/.bin/vp test packages/headless/tests/avatar.test.ts` (`vite-plus@1.2.0`, `vitest@5.0.4`):
  - `--coverage.reporter=json --coverage.reportsDirectory=<dir>` without `--coverage` or `--coverage.enabled`: exits 0 without enabling v8 coverage; `<dir>` is not created.
  - `--coverage.reporter=json --coverage.reportsDirectory=<dir> --coverage --coverage.include='packages/headless/dist/avatar.js'` (bare `--coverage` trailing the dot flags): exits 0, falls back to the default text summary; `<dir>` is not created.
  - `--coverage --coverage.include='packages/headless/dist/avatar.js' --coverage.reporter=json --coverage.reportsDirectory=<dir>`: writes `<dir>/coverage-final.json` with all 13 `fnMap` entries and hit counts (`Fallback` `fn 10` = 6 hits vs its spread `.forEach` `fn 12` = 1 hit from the single `Fallback({ children: "M", title: "Member" })` call in `packages/headless/tests/avatar.test.ts`).
  - `--coverage --coverage.include='packages/headless/dist/avatar.js' --coverage.reporter=lcov --coverage.reportsDirectory=<dir>`: writes `<dir>/lcov.info` and `<dir>/lcov-report/`.
  - `--coverage.enabled` placed either before or after `--coverage.reporter=json --coverage.reportsDirectory=<dir>` (with `--coverage.include='packages/headless/dist/avatar.js'`): writes `<dir>/coverage-final.json`.
- 2026-12-20, `./node_modules/.bin/vp test packages/resource/tests --coverage --coverage.include=packages/resource/dist/internal/online.js --coverage.reporter=json --coverage.reportsDirectory=coverage/08-probe` without `NODE_OPTIONS=--expose-gc`: exit 1 (`ReferenceError: gc is not defined` at `packages/resource/tests/cache-scope-gc.test.ts:55`) and `coverage/08-probe` never created; prefixed with `NODE_OPTIONS=--expose-gc` and with `--coverage.reportOnFailure`: exit 0 and `coverage-final.json` written.
- Re-read 2026-12-20: at 100 % Lines the text cell lists the lines holding a partially covered branch, not zero-hit statements (`nodeMissing` in `node_modules/@vitest/istanbul-lib-report/dist/reports/text/index.mjs`, `lines.pct === 100` → `getBranchCoverageByLine()`), so a branch gap prints numbers there and a 0-hit function prints nothing; either way the JSON names the gap.
