---
title: Format registry.json with vp fmt after edits
description: Run vp fmt on packages/ui/registry/registry.json after line-wise or jq edits; oxfmt collapses arrays up to 100 chars, preserves jq-broken object literals like darkFiles, and never sorts JSON arrays.
tags: [ui, registry-json, formatting, oxfmt, vp-fmt, jq]
confirmed: 2026-12-12
---
# Why

`packages/ui/registry/registry.json` is checked by `vp fmt` (`oxfmt`), whose default `printWidth` is `100` (`node_modules/oxfmt/configuration_schema.json`; `vite.config.ts` sets only `fmt.ignorePatterns`, despite its comment citing `printWidth 80`). `oxfmt` collapses every JSON array whose inline form fits `<= 100` chars and wraps longer arrays (`>= 101` chars) multi-line. After any edit that shortens an array across that boundary — such as `sidebar.styles.css.registryDependencies` (96 chars inline) — hand-keeping the multi-line shape breaks `vp fmt --check` and `vp run lint`, so run `./node_modules/.bin/vp fmt packages/ui/registry/registry.json` (not `vp check`, whose oxlint step fails on standalone `.json` paths with `No files found to lint`).

`jq` followed by `vp fmt` re-compacts all 331 inline arrays back to house style with zero array diff, leaving two `jq`-specific quirks plus one `oxfmt` limit to watch:
- `oxfmt` defaults to `objectWrap: "preserve"`, so `jq` expanding `"darkFiles": { "tokens.ts": "tokens.dark.ts" }` across 3 lines is not re-collapsed by `vp fmt` (both forms pass `vp fmt --check`, so restore that line or edit line-wise to avoid an unrelated 3-line diff).
- `jq` preserves existing key order but appends newly assigned keys (such as `.deps = [...]` on a variant without `deps`) after `registryDependencies` unless the object keys are constructed in order.
- `oxfmt` never sorts JSON arrays (`sortPackageJson` applies to `package.json` only), so maintain desired array ordering explicitly.

# Evidence

2026-12-12 (`vite-plus` v1.2.0, `oxfmt` v0.73.0):
- `node_modules/oxfmt/configuration_schema.json`: `printWidth` default `100`; `objectWrap` default `"preserve"` (JS/TS/JSON); `sortPackageJson` restricted to `package.json`. `vite.config.ts`: `fmt` sets only `ignorePatterns`.
- `./node_modules/.bin/vp fmt --check packages/ui/registry/registry.json` → exit 0 (`All matched files use the correct format`).
- `./node_modules/.bin/vp check packages/ui/registry/registry.json` → exit 1 (`pass: All 1 file are correctly formatted`, then `error: Linting could not start / No files found to lint`).
- `jq . packages/ui/registry/registry.json | ./node_modules/.bin/vp fmt --stdin-filepath=packages/ui/registry/registry.json | diff -u packages/ui/registry/registry.json -` → 13 unified-diff lines consisting solely of `"darkFiles": { "tokens.ts": "tokens.dark.ts" }` expanding to 3 lines; 0 array diffs across all 331 single-line arrays and 1 multi-line array (`sidebar.styles.tailwind.registryDependencies`, 102 chars inline).
- Boundary probes via `./node_modules/.bin/vp fmt --stdin-filepath=packages/ui/registry/registry.json`: 100-char inline array collapses to 1 line; 101-char inline array wraps multi-line; expanding `sidebar.styles.css.registryDependencies` (96 chars inline) to multi-line rewrites back byte-identical to HEAD; `printf '{"deps": ["z", "a", "m"]}\n'` outputs `{ "deps": ["z", "a", "m"] }` (unsorted).
- `jq '.entries.button.styles.tailwind.deps = ["@hellajs/headless"]' packages/ui/registry/registry.json | ./node_modules/.bin/vp fmt --stdin-filepath=packages/ui/registry/registry.json` appends `"deps"` after `"registryDependencies"` on the modified variant.
