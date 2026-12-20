---
title: Expect a ternary that replaces a never-run destructuring default to surface as new uncovered branches under vitest coverage-v8
description: "vitest coverage-v8 lists no gap for a never-executed array-destructuring default (`const [k, v = \"\"] = part.split(\"=\")`), but lists the equivalent explicit arms (`eq === -1 ? part : part.slice(0, eq)`) as uncovered until a test reaches them: a delta converting one into the other adds uncovered arms and lowers the branch percentage, so a \"no new uncovered branch\" DoD names a reaching test instead of premising that existing tests cover the arm."
tags: [discovery, coverage, vitest, v8, branches, destructure, default-value, ternary, uncovered, dod, worker, router, match]
confirmed: 2026-12-20
---

# Why

A DoD that pins "no new uncovered branch in X" and justifies it with "existing tests exercise the arm" reads true at authoring: the pre-delta table shows no gap, because the old destructuring default never appeared in it. After the delta the table lists the new ternary lines, the branch percentage drops below baseline, and the worker must adjudicate a coverage gap the contract itself created, mid-run, with the suite count often pinned by another DoD. Attribution is cheap once expected: diff the first post-delta table against the baseline, `rg` the tests for an input that reaches the arm, and when none exists add the smallest reaching test in a file no per-file count DoD pins, disclosed as a contract deviation.

# Evidence

2026-12-20, `vp run coverage router` in a fresh component worktree.

- Baseline: `Tests 270 passed (270)`, branches `412/426` (96.71 %), `dist/internal/match.js` uncovered `108` only.
- A probe for a bare query key in a URL literal (`rg` over `packages/router/tests` for `\?[a-zA-Z]+` followed by a quote, a backtick, or an ampersand) found nothing, so no test executed the `[k, v = ""]` default in `packages/router/lib/internal/match.ts` `parseQuery` — yet the baseline table carried no line for it.
- After replacing that line with `const eq = part.indexOf("=");`, `const key = eq === -1 ? part : part.slice(0, eq);`, `const value = eq === -1 ? "" : part.slice(eq + 1);` (plus three tests on other inputs): `Tests 273`, branches `416/431` (96.51 %), `match.js` uncovered `25-26` — the two `-1` arms, read back from `packages/router/dist/internal/match.js` at those lines.
- One test in `packages/router/tests/routing.test.ts` with `url: "/search?q"` asserting `route().query["q"]` is `""` moved the run to `Tests 274`, branches `418/431` (96.98 %), `match.js` absent from the table.
