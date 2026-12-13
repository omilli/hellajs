---
title: Scope static checks to one package with vp check <path>
description: "./node_modules/.bin/vp check [paths] runs the fmt check + oxlint + tsgolint type-check over one package (lib AND its tests) in about a second — the mid-audit verification form; the repo-wide `vp run lint` gate stays the Definition of Done."
tags: [vp, lint, typecheck, tsgolint, scoped, audit]
confirmed: 2026-12-08
---

# Why

`vp run lint` is the only documented static-checks entry, and it is repo-wide: fine as a
completion gate, wasteful when an audit or a mid-flight edit needs to know whether ONE
package's lib + tests are lint- and type-clean right now. `vp check` accepts `[PATHS]...`
("File paths to pass to fmt and lint", per `vp check --help`); a package path scopes all
three checkers to that subtree, tests included — the type-check program still resolves the
whole workspace, so cross-package types are real, not stubbed. `--no-fmt` skips the format
stage when the formatter was just run. Do not confuse it with the bare `node_modules/.bin/oxfmt`
(which finds no repo config and applies foreign defaults) — `vp check` carries the
`vite.config.ts` `fmt`/`lint` blocks.

# Evidence

2026-12-08: `./node_modules/.bin/vp check --no-fmt packages/dom` → "pass: Found no warnings,
lint errors, or type errors in 91 files (1.1s, 8 threads)" — 91 files = the 40 `lib/` sources
plus the 47 `tests/*.test.tsx` + helpers, so tests were in the program. `vp fmt --check
packages/dom/lib packages/dom/tsconfig.json` → "All matched files use the correct format … 40
files" (exit 0). Neither run rebuilt `dist/`; neither is a substitute for `vp run coverage`,
which remains the test gate.
