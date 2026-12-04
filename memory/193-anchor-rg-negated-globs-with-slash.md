---
title: "Anchor rg negated globs that contain a slash: -g '!types/*' never excludes packages/<pkg>/lib/types/"
description: "rg matches a -g glob with a slash against the path as searched, so `rg -n 'X' packages/headless/lib -g '!types/*'` still prints `packages/headless/lib/types/*.d.ts` hits; exclude a nested directory with `-g '!**/types/*'` (or search from the package lib dir) and probe the negated glob's match set before writing it into a DoD."
tags: [rg, glob, negation, anchoring, probe, dod, types, d.ts, exclusion]
confirmed: 2026-12-03
---
# Why

A negated `-g` glob containing a slash is anchored to the search root as given (gitignore semantics), not matched as a suffix. Running `rg -n 'ResizeObserver' packages/headless/lib -g '*.tsx' -g '*.ts' -g '!types/*'` from the repo root prints `packages/headless/lib/types/components.d.ts:1716` and `:1762` — the `!types/*` pattern never matches a path that starts with `packages/headless/lib/`, so the intended exclusion is a no-op and a "lists only `internal/observe.ts`" DoD is unsatisfiable as written. The same probe run from `packages/headless/lib` (path `.`) DOES exclude `types/`, which makes the behavior look flaky across invocations.

# Evidence

2026-12-03, `packages/headless`: the probe above printed the two `types/components.d.ts` JSDoc lines with `-g '!types/*'`; re-running with `-g '!**/types/*'` printed only `internal/observe.ts`. rg documents `-g` as gitignore-style globs matched against the file path; a pattern with an embedded slash is relative to the search root, a bare name matches at any depth.
