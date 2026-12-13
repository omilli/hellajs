---
title: Drop to vp check --fix when a format fix is needed
description: "`vp run lint` does not forward `--fix` to `vp check`; run `./node_modules/.bin/vp check --fix [path]` (or `vp run format [path]` for formatting only), then re-run `vp run lint` for the gate."
tags: [lint, formatting, vp, oxfmt, fix]
confirmed: 2026-12-13
---
# Why

A red lint from a formatting issue (long lines, quoting, array collapse) suggests `vp run lint --fix`, but `package.json` chains `"lint": "npx vp check && npm run lint:guards && npm run lint:structure"`: `vp run` executes `npx vp check` without `--fix` and appends extra flags only to the trailing `npm run lint:structure`. With an unformatted file, `npx vp check` exits 1 immediately with files unchanged; even on a clean tree, the trailing `npm run lint:structure --fix` exits 1 with `npm error code EUNKNOWNCONFIG` (`Unknown cli flag: --fix`). Fix via `./node_modules/.bin/vp check --fix [path]` (formats and applies safe lint auto-fixes such as `prefer-const` while checking types) or `vp run format [path]` / `./node_modules/.bin/vp fmt [path]` (formatting only, faster when skipping oxlint/tsgolint), then re-run `vp run lint` for the full gate.

# Evidence

- Source: `package.json` (`"lint": "npx vp check && npm run lint:guards && npm run lint:structure"`, `"format": "npx vp fmt"`), `vite.config.ts` (`fmt` ignorePatterns; `lint` block with `options: { typeAware: true, typeCheck: true }` and `jsPlugins: ["./lint/hellajs.js"]`), `lint/hellajs.js`, and root `AGENTS.md` §Scripts (`lint` and `format` rows).
- Verified under `vp v1.2.0` (`oxfmt v0.73.0`, `oxlint v1.88.0`, `oxlint-tsgolint v7.0.2004`):
  - On an unformatted probe `.ts` file under `scripts/`, both `./node_modules/.bin/vp run lint --fix` and `./node_modules/.bin/vp run lint -- --fix` ran `$ npx vp check` (no `--fix`), exited 1 (`Found formatting issues in 1 file … Run \`vp check --fix\` to fix them.`), and left the file unchanged.
  - `./node_modules/.bin/vp check --fix` (unscoped and scoped to the probe file) exited 0, reformatted only the probe file, auto-fixed `prefer-const`, and left non-autofixable `eslint(no-unused-vars)` warnings and tracked files untouched.
  - `./node_modules/.bin/vp run format <path>` and `./node_modules/.bin/vp fmt <path>` both exited 0 and formatted the probe file in place without running oxlint/tsgolint.
  - On a clean tree, `./node_modules/.bin/vp run lint --fix` exited 1 at `$ npm run lint:structure --fix` (`npm error code EUNKNOWNCONFIG`), while `./node_modules/.bin/vp run lint` exited 0 (`vp run: 3/3 successful`).
