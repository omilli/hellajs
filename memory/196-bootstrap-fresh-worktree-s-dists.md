---
title: Bootstrap a fresh worktree's dists with vp run coverage, not a lone single-package bundle
description: "`vp run coverage <pkg>` runs the unscoped `scripts/bundle.ts --quiet` first (every package in dependency order), so in a fresh component worktree its baseline run IS the dist bootstrap - no manual per-package `vp run bundle` chain. `node ./scripts/bundle.ts <pkg>` builds only that one package (no dependency walk), so a single-package bundle DoD (e.g. the ui docs-ui regen) must run AFTER a coverage run or the registry `.d.ts` typecheck fails on unresolved `@hellajs/*` dists."
tags: [worktree, bootstrap, coverage, bundle, dist, worker, docs-ui, lint]
confirmed: 2026-12-04
---

# Why

A fresh component worktree ships no gitignored `dist/` outputs. The worker skill's Bootstrap paragraph prescribes per-package pre-builds derived from the verification command's import graph - for the coverage gate that work is redundant, because `scripts/coverage.ts` bundles every package before its tests. The trap is the opposite order: a plan DoD that runs `node ./scripts/bundle.ts <pkg> --quiet && node ./scripts/docs-ui.ts <entries>` (or any single-package bundle) BEFORE any coverage run fails in a fresh worktree - the ui registry `.d.ts` typecheck resolves `@hellajs/*` through built dists - and the failure reads like a broken plan rather than an ordering slip. Establish the coverage baseline first; it leaves every dist in place for the single-package bundle, `docs-ui`, and `vp run lint` (whose type-check reads the same dists).

Install surface for the lint gate: `docs/**` sits in the `lint.ignorePatterns` block of `vite.config.ts`, so `docs/` needs no `npm install` for `vp run lint`; every standalone `examples/*` does.

# Evidence

2026-12-04, fresh worktree `../hellajs-wt/plans-ui-code-best-practices-sweep` (cut from `v2`, zero base drift), no manual pre-build. `scripts/coverage.ts` `main()` calls `execCommand(process.execPath, ["./scripts/bundle.ts", "--quiet"], { cwd: projectRoot })` on BOTH the unscoped path and the scoped `vp run coverage <pkg>` path, before `runTests`. `scripts/bundle.ts` `main` sets `const buildAll = !packageName` and, when a name is passed, calls `buildPackageEntry(packageName, ...)` -> `buildSinglePackageEntry` (one package, no dependency walk); only `buildAll` reaches `buildAllPackagesFromOrder(PACKAGE_GRAPH.buildOrder, ...)` (`scripts/bundle/orchestrate.ts`). Observed: `vp run coverage ui` exit 0 (85 files / 1813 tests) with every `packages/*/dist` built as a side effect; afterwards `node ./scripts/bundle.ts ui --quiet && node ./scripts/docs-ui.ts drawer resizable` exit 0 and `vp run lint` exit 0. `rg -n 'docs/\*\*' vite.config.ts` prints the lint `ignorePatterns` entry.
