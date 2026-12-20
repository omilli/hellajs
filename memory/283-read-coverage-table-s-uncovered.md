---
title: "Read the coverage table's Uncovered Line #s column as branch-gap lines, not statement gaps"
description: "When a file reports 100% lines but less than 100% branches, the vitest text reporter's `Uncovered Line #s` column lists the lines whose branch coverage is below 100% (an untaken `if`/`else` arm, a ternary arm), not unexecuted statements, and it merges consecutive listed lines into one `a-b` range when no branch-bearing line sits between them, so a refactor that moves a fully-covered ternary out of a callback turns `18,22` into `19-23` with no coverage change. Confirm through the JSON report (`--coverage --coverage.reporter=json`) before reading such a delta as a regression."
tags: [discovery, coverage, vitest, text-reporter, branches, verification, false-alarm]
confirmed: 2026-12-17
---

# Why

The column header reads as "statements never executed", but the reporter fills it from two different sources. When a file's line percentage is below 100 it lists unexecuted statement lines (`getLineCoverage()`); when the line percentage is exactly 100 it switches to `getBranchCoverageByLine()` and lists every line whose branch coverage is below 100%. Lines without branches are absent from that map, and the renderer's reducer keeps extending the current range until a covered entry resets it, so entries that are absent never break the range: two branch-gap lines separated only by branch-less lines print as one `a-b` range although every statement between them ran.

A worker comparing before/after tables after a refactor sees two discrete lines become a five-line range, suspects a coverage regression, and re-runs the gate or chases a phantom gap. One JSON report settles it: statement hits on the in-between lines are non-zero and only the two arms are at zero.

# Evidence

- `node_modules/@vitest/istanbul-lib-report/dist/reports/text/index.mjs` (`nodeMissing`): `let n = t.lines.pct; ... if (n === 100) r = Object.entries(i.getBranchCoverageByLine()).map(([e, { coverage: t }]) => [e, t === 100]); else r = Object.entries(i.getLineCoverage());` then the reducer pushes `[line]` for the first uncovered entry and, until a covered entry resets its flag, assigns `e[e.length - 1][1] = line`.
- 2026-12-17, `vp run coverage resource`, `packages/resource/dist/internal/polling.js` at 100% lines / 88.23% branches: the column read `18,22` before and `19-23` after the tick callback's fully-covered ternary (`isFunction(refetchInterval) ? ... : ...`) moved into a helper declared above the callback.
- `./node_modules/.bin/vp test packages/resource/tests --coverage --coverage.include=packages/resource/dist/internal/polling.js --coverage.reporter=json --coverage.reporter=text --coverage.reportsDirectory=node_modules/.u03-cov` wrote `coverage-final.json` with the statements on lines 20, 21, and 22 at 109, 92, and 92 hits, and exactly two zero-count arms: `if (stopped) return;` (`b: [0, 109]`, line 19) and the tick-time `if (nextInterval && nextInterval > 0)` (`b: [92, 0]`, line 23).
