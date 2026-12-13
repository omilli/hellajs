---
title: Assert a docs-surface glob's file set; `**` without recursive=True skips depth-0 files like docs/index.mdx
description: "Python glob.glob('packages/*/docs/**/*.mdx') without recursive=True treats ** as *, so every packages/*/docs/index.mdx (depth 0) sits silently outside the probe, counter, and generator, and a baseline measured with the same glob cannot reveal the hole."
tags: [docs, probe, glob, recursive, index.mdx, sweep, plan]
confirmed: 2026-12-13
---
# Why

A docs sweep's probes (class counters, refiners, candidate generators) share one SURF glob. When it silently omits nine files, every count and every `files=0` DoD is true of a smaller corpus than the contract names: the index docs are never touched, and the plan's own baseline check cannot surface the gap because author and verifier ran the same glob.

# Evidence

`python3 -c "import glob; print(len(glob.glob('packages/*/docs/**/*.mdx')), len(glob.glob('packages/*/docs/**/*.mdx', recursive=True)))"` prints `183 192` (re-verified 2026-12-13, Python 3.14.4); the 9-file difference is exact: every `packages/*/docs/index.mdx` across the nine workspaces (`core`, `css`, `dom`, `headless`, `resource`, `router`, `ssr`, `store`, `ui`). Python's `glob.glob` docstring confirms `**` matches zero or more directories only when `recursive=True`. Historically (2026-11-25, prior to commit `3648bc65`), this omission hid a bare `the portaled Toaster` on `packages/headless/docs/index.mdx` and two duplicate cross-reference links on `packages/css/docs/index.mdx` from a docs sweep's generator and counter.
