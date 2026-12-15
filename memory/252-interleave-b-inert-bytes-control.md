---
title: Interleave A/B with an inert-bytes control before calling a dom macro-bench delta a regression
description: "The dom macro-bench (`vp run bench`) drifts about 10 % within hours on byte-identical code and its `clear` op moves ±4 ms on never-executed bundle bytes, so a post-change run against a fixed baseline over-attributes: alternate baseline/change builds three times, add a dead-bytes control, and make the changed symbol throw before calling a delta code."
tags: [bench, dom, performance, noise, interleave, inert-control, layout, worktree, attribution]
confirmed: 2026-12-15
---
# Why

`vp run bench` reports one median per op per invocation, and the obvious protocol (take a baseline, land a change, run once, compare) misattributes on this bench two ways. The machine drifts: a byte-identical baseline read `clear` at 39.55-40.60 ms and, hours later, 42.4-45.3 ms (about +10 %). Bundle layout moves frame-polled ops: a change adding only never-executed bytes shifted `clear` by a reproducible +3 to +5.5 ms (paired, 3 of 3 rounds), and inert dead bytes added to the baseline reproduced the same band. Against the fixed baseline the change read +21 %; interleaved it was +11 % of tree effect, none of it executed code. A run stopped on the fixed-baseline number stops on noise.

# Evidence

2026-12-15, worktree on `v2` at `768e41b8`, Chrome 158, 4x throttle, default `--runs=10` (about 95 s per invocation). `scripts/bench/driver.ts` polls each op's predicate on `requestAnimationFrame`, so small ops quantize to frames (`select` 15.85-22.25, `update-10th` 33.5-36.9, `clear` 38.8-48.8 across the day).

- Drift: `examples/bench/dist/main.js` at 57,672 bytes, same tree, two sets of runs — `clear` 39.95 / 40.60 / 39.55, then 42.4 / 45.3.
- Interleave (baseline A vs change B, alternating, 3 pairs, one window): `clear` A 42.9 / 45.0 / 38.8 vs B 47.7 / 48.0 / 44.2, paired +4.9 / +3.0 / +5.5; every other op mixed-sign.
- Inert control C (baseline plus an unreachable statement inside `runReactiveChild`'s isDynamic arm, bundle 57,867 bytes): `clear` 48.0 / 45.0 (+8.5 % over A).
- Throw probe: the change with `createRegionProxy`'s body starting `throw new Error(...)` — `vp run bench` exit 0, all 8 ops verified, so the changed function never executes in `examples/bench` (`src/Row.tsx` children are a signal and a prop getter; no isDynamic child).
- Bundle contents: `rg -n 'clearRenderedNodes|createRegionProxy' examples/bench/dist/main.js` printed only `createRegionProxy` (the hydrate/Lazy/Suspense callers are tree-shaken), so a `packages/dom/lib` edit outside the `mount` + `ForEach` import graph can be absent from the bench.
- Worktree switching without touching the user's stash stack: `git stash push -m "<unique marker>" -- <pathspecs>`, assert `git stash list -1` carries the marker before `git stash pop`, and print a `rg -c` probe of the changed symbol before each run.

# Ritual

One run per checkpoint as a tripwire. On any op over +10 %: stash-switch three A/B pairs (verify the arm before each run), add a dead-bytes control, and for a "never executes" claim make the symbol throw and re-run.
