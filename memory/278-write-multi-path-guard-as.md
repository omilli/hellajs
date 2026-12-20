---
title: Write a multi-path guard as separate ifs when arm ownership must be read from v8 coverage
description: "Under `vp run coverage` (v8 provider, v8-to-istanbul JSON), consecutive guard `if` statements are reported as separate two-arm `if` branches, but `if (!a || isB(a))` is one branch whose then-arm counts both paths together, so a coverage report cannot show whether any test drives the second path. When a plan's DoD claims an owner for one path of a guard, write the guard as its own `if` and read the arm counts from `coverage-final.json`; never attribute an owner by reading test names."
tags: [coverage, v8, v8-to-istanbul, branch, guard, plan, dod, verification, resource]
confirmed: 2026-12-20
---
# Why

The coverage gate's JSON report is the only mechanical witness of which paths a suite drives, and its resolution stops at the statement level. `if (!entry) return; if (isExpired(entry)) return;` yields two `if` entries with four counts; `if (!entry || isExpired(entry)) return;` yields one entry whose then-count is the sum of both paths. A missing-path gap hides behind a healthy-looking arm, and a DoD that names an owner from the test's title is a guess — one such attribution cited a test that refetched with `force: true` and never reached the guarded code, while a marker on the path fired 0 times across 287 tests.

# Evidence

2026-12-20, `packages/resource`, `./node_modules/.bin/vp test packages/resource/tests --coverage --coverage.include=packages/resource/dist/resourceCache.js --coverage.reporter=json --coverage.reportsDirectory=coverage/.u07-arm` (run with `NODE_OPTIONS=--expose-gc`; `coverage-final.json`): `getCacheData` reported `(100, 'if', [1, 2])`, `(102, 'if', [0, 2])`, `(103, 'if', [1, 1])` for its three consecutive guards; `getCacheEntry` with `if (!entry || isExpired(entry))` reported a single `(126, 'if', [17, 30])` plus a `binary-expr` for the optional chain only. After the scratch rewrite into two guards plus one scenario driving an expired entry, the same report read `[(126, [18, 31]), (127, [1, 30])]`. An optional chain used as an expression statement (`map.get(k)?.delete(x)`) produced no branch entry at all.
