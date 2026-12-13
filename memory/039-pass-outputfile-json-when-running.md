---
title: Pass --outputFile.json when running vp test with the json reporter
description: "`./node_modules/.bin/vp test <paths> --reporter=json` alone writes only a stub to stdout and drops the real blob at .vitest/json/output.json — which then trips the fmt check in `vp run lint`."
tags: [vitest, reporter, json, triage, lint]
confirmed: 2026-12-12
---
# Why

Vitest 5's `JsonReporter` writes to `<root>/.vitest/json/output.json` by default (not
stdout, unless `stdout: true` is set on the reporter tuple in config): a bare
`--reporter=json` CLI run prints only a single-line pointer
(`JSON report written to <root>/.vitest/json/output.json`), and because `.vitest` is in
neither `.gitignore` nor `vite.config.ts`'s `fmt.ignorePatterns`, the untracked JSON
file fails `vp check`'s formatting gate on the next `vp run lint`. Both cost a
round-trip per failure-enumeration run — pass an explicit path inside a gitignored and
fmt-ignored scratch dir (such as `packages/ui/tests/cli/.tmp/` or `logs/`).

# Evidence

- Vitest 5.0.4 `JsonReporter.onTestRunEnd` and `createReport(ctx, "json")`
  (`node_modules/vitest/dist/chunks/cli-api.*.js`): when `outputFile` is unset and
  `options.stdout` is falsy, writes `output.json` under `<root>/.vitest/json` and logs
  `JSON report written to <root>/.vitest/json/output.json`.
- `.gitignore` and `vite.config.ts` (`fmt.ignorePatterns`): neither excludes `.vitest/`,
  while both exclude `packages/ui/tests/cli/.tmp/`.
- Verified 2026-12-12:
  - `./node_modules/.bin/vp test packages/core/tests/env.test.ts --reporter=json` prints
    only the `.vitest/json/output.json` pointer line, and `./node_modules/.bin/vp check`
    exits 1 (`error: Formatting issues found` on `.vitest/json/output.json`).
  - Command shape that passes `vp fmt --check` with clean `git status`:

        ./node_modules/.bin/vp test <paths> --reporter=json \
          --outputFile.json=packages/ui/tests/cli/.tmp/<name>.json

  - `./node_modules/.bin/vp test --help` documents `--reporter` and `--outputFile`
    (with cac dot notation `--outputFile.<reporter>=<path>`). Clean up a stray default
    sink with `rm -rf .vitest` before re-running lint.
