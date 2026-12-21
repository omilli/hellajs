---
title: "Re-read the coverage row after adding dispose-in-finally to a leaking debounce test: the leaked listener may be the only coverer of an arm"
description: "Under `pool: \"forks\"` + `isolate: false` an undisposed handle leaves its `window` listener on the fork-shared `window`, so a later test that dispatches the same event type runs it too and can be the ONLY execution of a guard arm in the code under test; adding the mandated `finally { handle.dispose(); }` then drops that arm to zero and the package row below its baseline with no source change. Take a JSON coverage reading of the file alone before and after the hygiene edit, attribute a newly zero arm through the istanbul `fnMap`, and give the leaked path an explicit test of its own."
tags: [tests, vitest, isolate, forks, window, listeners, coverage, istanbul, hygiene, dispose, persistStore, pagehide]
confirmed: 2026-12-21
---
# Why

Coverage earned by accident is invisible until the accident is removed. A test that never disposes
a handle leaves its `window` listener registered on the fork-shared `window`; the next test that
dispatches the same event type runs that leaked listener as well, executing whatever guard it
reaches (typically an early return). The v8 text table shows the arm covered, so nothing flags it.
The edit that adds `finally { handle.dispose(); }` (required hygiene) removes the listener, and the
arm falls to zero: the row drops below its baseline and a planned "100 % in every column" no longer
holds although no source changed. Reading the row only after the edit makes this look like a
regression in the code under test; it is a coverage gap the hygiene exposed, and the remedy is an
explicit test for the leaked path, not keeping the leak.

# Evidence

2026-12-21, vitest 5 via `./node_modules/.bin/vp test <file> --coverage
--coverage.include='packages/store/dist/*.js' --coverage.reporter=json`, file
`packages/store/dist/persistStore.js`, arm = `flushPending`'s `if (pendingWrite === void 0) return;`
(dist line 41 at that date).

- Baseline `packages/store/tests/persist.test.ts` (undisposed debounce tests) run alone: that arm
  counted `[1, 2]`. The single hit came from the earlier "coalesces rapid writes" test's leaked
  `pagehide` listener receiving the later "flushes a pending debounced write on pagehide" test's
  `window.dispatchEvent(new Event("pagehide"))`; `rg -n pagehide packages/*/tests` listed that one
  dispatch site, always with a write pending, so nothing reached the early return on purpose.
- After `finally { handle.dispose(); }` on both debounce tests: `[0, 2]`, and `vp run coverage store`
  printed the row `99 | 97.77 | 100 | 100`, uncovered `41` (baseline `97.02 | 88.88 | 100 | 100`,
  uncovered `56,117,135-138`).
- One added test that dispatches `pagehide` on a debounce handle with nothing pending (then
  disposes before asserting) restored `[1, 3]`; the full suite then read 101/101 statements, 45/45
  branch arms, 20/20 functions for that file.

Attribution method: per-arm counts from `branchMap`/`b`, the enclosing function read from `fnMap`
(the key is `fnMap`, not `functionMap`; an if-branch else-location is an empty `{}`, so locate a
branch by its own `loc` line). A whole-suite bare `vp test` needs `NODE_OPTIONS=--expose-gc` and a
failing run writes no JSON at all.
