---
title: Bench core hot-path edits with interleaved A/B builds and an inert control
description: "Single before/after runs of packages/core/benchmarks/signals.bench.ts cannot resolve a delta under ~10 % — compare interleaved rounds of two dist builds through scratch node_modules/@hellajs/core copies, paired medians per round, against an inert-bytes control."
tags: [bench, mitata, core, performance, noise, verification]
confirmed: 2026-12-14
---
# Why

The micro-bench is the only speed signal for core's reactive hot paths (`vp run coverage core` and `vp run lint` are blind to it), and its noise is the same size as the deltas that matter: one process run per variant shows paired round spreads of several percent with outliers past ±15 %, and two builds of byte-identical hot code differ by about ±5 % because of JIT layout. Reading one before/after table by eye either merges a real regression or blocks a neutral change. Interleaving cancels slow drift (clock ramp, background load), pairing per round removes run-level speed, and the inert control sizes the layout noise for the exact rows under test.

# Evidence

- `packages/core/benchmarks/signals.bench.ts`: 31 mitata benches (`bench`/`group`/`run({ colors: true })`), imports `@hellajs/core` (resolves `packages/core/dist/index.js`, per-module ESM), one process run ≈ 28 s under `node` 26.5.0 pinned with `taskset -c 2`; needs `vp run bundle core` first.
- Harness that worked (2026-12-14, i7-1185G7, `powersave` governor): build variant A, copy `packages/core/package.json` + `dist/` into `<gitignored scratch>/A/node_modules/@hellajs/core/` beside a byte copy of the bench file (Node resolves the shadow first; `mitata` still walks up to the root `node_modules`), build variant B the same way after a transient `git apply` of the change (revert, confirm `git status --porcelain` is empty), then alternate A/B per round (odd rounds A then B, even rounds B then A; 15 rounds = 30 runs ≈ 15 min). Verify with `node --input-type=module -e "console.log(import.meta.resolve('@hellajs/core'))"` from each scratch dir.
- Inert-bytes control: a third build of the baseline plus a never-called `export function` placed before the edited function, run in a Latin-square order with A and B (12 rounds). It moved one computed row by +4.4 % (11/12 rounds) and the untouched rows by −5.2 %…+3.7 % (the bimodal `signalArray/create` row excluded) — the layout noise band.
- Decision rule that held: per row, exact one-sided Mann-Whitney on per-run `avg` (after > before) plus paired sign/Wilcoxon on per-round ratios; a slowdown counted only at p ≤ 0.002 with a median delta ≥ +1 % and outside the inert control's band. mitata `avg` is the mean of sorted samples trimmed by two at each end (`node_modules/mitata/src/lib.mjs`); `min`/`p75` were no steadier.
- `node --trace-turbo-inlining signals.bench.ts` prints Maglev inlining decisions and each candidate's bytecode size (`Budget used: x/920`) — the cheapest way to see whether an edit grew a hot inlined function.

# Ritual

Never conclude from one pair of runs. Build both variants once, interleave ≥ 12 pinned rounds, add an inert control build when a verdict is close, and decide on paired medians per round.
