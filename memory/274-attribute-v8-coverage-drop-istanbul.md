---
title: Attribute a v8 coverage drop from istanbul statement counts, not the Uncovered column
description: "The v8 text table's `Uncovered Line #s` column is not a zero-statement list: it listed lines 7-13 of `packages/dom/dist/internal/selectors.js` while the istanbul JSON showed lines 7-9 each executing 15 times and a single zero statement (a `return;`). Attribute a below-baseline drop from `--coverage.reporter=json` `statementMap`/`s`, `branchMap`/`b` and `fnMap`/`f` counts; that `return;` is `ensureRefObserver`'s already-created guard, reached only by a SECOND lazy registration inside one test. The column switches source at 100 % Lines (`nodeMissing`, `@vitest/istanbul-lib-report` `reports/text`): below it lists zero-hit statement lines, at it the lines holding a partially covered branch, and a range runs to the next listed line — so covering a file's last uncovered statements makes the cell longer (a mode switch, not a regression)."
tags: [discovery, coverage, v8, istanbul, json, uncovered-lines, nodeMissing, branch-lines, selectors, ensureRefObserver, registerMultiOp, dom, tests, split]
confirmed: 2026-12-20
---

# Why

A test-only refactor (a one-behavior split, a rename, a reset removal) can move the coverage
totals without touching `lib/`. The gate prints only the v8 text table, and that table's
`Uncovered Line #s` column compresses a range across lines whose statements DID execute, so
reading it as "these statements never ran" sends the worker hunting for executions that were
never lost, or the opposite: a single real zero hides inside a long listed range. The unit of
attribution is the istanbul statement count, read from the JSON reporter in the same run.

The column also switches source when a file reaches 100 % Lines: below that it lists zero-hit
statement lines (`getLineCoverage`), at 100 % it lists every line holding a partially covered
branch (`getBranchCoverageByLine`), and a range runs from one listed line to the next even
across unlisted lines between them. Covering a file's last uncovered statements therefore makes
its cell longer, not shorter — the new numbers are branch-partial lines, none a zero-hit
statement — and a zero-hit statement that shares its line with an executed one (an un-taken
`if (…) throw …;` consequent) never shows below 100 % Lines either.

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
- 2026-12-20, `vp run coverage resource` before and after five tests reaching guard throws (no
  `lib/` change): `dist/resourceCache.js` read `97.65 / 88.79 / 100 / 98.9`, cell `224,250,267`
  (its three zero-hit statement lines); after, `98.66 / 91.37 / 100 / 100`, cell
  `21-23,70,130,140-142,279,375,389,405`. The same suite with `--coverage
  --coverage.include='packages/resource/dist/resourceCache.js' --coverage.reporter=json
  --coverage.reportsDirectory=coverage/<probe>` held 295/299 statements (zero-hit statement
  lines 70, 130, 140, 142), 106/116 branches, 273/273 lines, partially covered branch lines 21,
  23, 70, 130, 140, 142, 279, 375, 389, 405; the printed ranges `21-23` and `140-142` absorb
  lines 22 and 141, which hold no branch. Source: `nodeMissing` in
  `node_modules/@vitest/istanbul-lib-report/dist/reports/text/index.mjs` — `if (lines.pct === 100)`
  the entries come from `getFileCoverage().getBranchCoverageByLine()` (a line is listed when
  its branch coverage is below 100), otherwise from `getLineCoverage()` (listed when the
  line's statement count is 0); the reduce opens a range at a listed line, extends it to the
  next listed line, and resets only on a listed line that is covered.

Report files belong under a gitignored directory (`.cache/` or `coverage/<probe>`), never a
root-level `.cache-<name>` file, and are deleted after reading.
