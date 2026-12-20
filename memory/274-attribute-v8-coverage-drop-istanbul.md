---
title: Attribute a v8 coverage drop from istanbul statement counts, not the Uncovered column
description: "The v8 text table's `Uncovered Line #s` column is not a zero-statement list: it listed lines 7-13 of `packages/dom/dist/internal/selectors.js` while the istanbul JSON showed lines 7-9 each executing 15 times and a single zero statement (a `return;`). Attribute a below-baseline drop from `--coverage.reporter=json` `statementMap`/`s`, `branchMap`/`b` and `fnMap`/`f` counts; that `return;` is `ensureRefObserver`'s already-created guard, reached only by a SECOND lazy registration inside one test."
tags: [discovery, coverage, v8, istanbul, json, uncovered-lines, selectors, ensureRefObserver, registerMultiOp, dom, tests, split]
confirmed: 2026-12-16
---

# Why

A test-only refactor (a one-behavior split, a rename, a reset removal) can move the coverage
totals without touching `lib/`. The gate prints only the v8 text table, and that table's
`Uncovered Line #s` column compresses a range across lines whose statements DID execute, so
reading it as "these statements never ran" sends the worker hunting for executions that were
never lost, or the opposite: a single real zero hides inside a long listed range. The unit of
attribution is the istanbul statement count, read from the JSON reporter in the same run.

The concrete zero matters on its own: `ensureRefObserver()` starts with
`if (refObserver || !hasDocument()) return;`, and `refObserver` is nulled by every
`resetTestState()`. The early return therefore runs only when a test registers a SECOND lazy
selector op before the next reset. `$collection(selector)` registers unconditionally;
`$ref(target)` registers only when `target` is a string matching nothing yet. A suite where
every test makes one registration leaves the guard at zero hits, and splitting the one test
that made two calls is exactly how that happens.

# Evidence

2026-12-16, `vp run coverage dom` on a 53-file suite: statements 1893/1946 and branches
918/1014 against a 1894/919 baseline; the only per-file row that differed was
`dist/internal/selectors.js` (`97.22 / 81.25`, uncovered `7-13,32,84-89`; baseline
`98.61 / 84.37`, `7,32,84-89`). The same suite with
`--coverage --coverage.include='**/dist/internal/selectors.js' --coverage.reporter=text --coverage.reporter=json --coverage.reportsDirectory=<gitignored dir> --no-file-parallelism`
printed `7-13` in the text table while `coverage-final.json` held: `statementMap` entries
starting at line 7 col 2, line 8 col 4 and line 9 col 4 each with `s` = 15; line 13 col 37
(the `return;`) with `s` = 0; `fnMap` `ensureRefObserver` = 20 and `registerMultiOp` = 20;
`branchMap` line 13 `if` = `[0,20]`. Repeated three times with identical readings.

- `packages/dom/dist/internal/selectors.js`: `function ensureRefObserver() { if (refObserver || !hasDocument()) return; … }`;
  its sole caller is `registerMultiOp` (`multiSelectors.set(selector, entry); ensureRefObserver();`);
  `resetSelectorState()` sets `refObserver = null` and `isMultiCheckScheduled = false`.
- `packages/dom/dist/$collection.js`: `registerMultiOp(selector, processNewNodes, initialNodes);` on every `$collection(selector)` call.
- `packages/dom/dist/$ref.js`: `registerMultiOp(selector, processNode)` inside `startWatching`, guarded by
  `if (isWatching || targetNode || !isString(target)) return;`.
- `packages/dom/tests/collection.test.ts` alone after the split: `registerMultiOp` = 13, the `return;` = 0, branch `[0,13]`.
  A scratch test making two `$collection` calls in one body: `registerMultiOp` = 2, the `return;` = 1, branch `[1,1]`.
- Adding `packages/dom/tests/ref.test.tsx` `two refs on missing elements share one selector watch`
  (`$ref(".late-a").text("A"); $ref(".late-b").text("B"); expect(multiSelectors.size).toBe(2);`, both elements appended,
  `checkMultiSelectors(); await delay(10);`, both texts asserted): the `return;` = 1, branch `[1,8]`;
  the full gate returned to 1894/919 with every per-file row equal to the baseline.

Report files belong under a gitignored directory (`.cache/` or `coverage/<probe>`), never a
root-level `.cache-<name>` file, and are deleted after reading.
