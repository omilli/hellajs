---
title: "Cover the collection cleanup walk's raw-member arm explicitly: a nested container of element stores never reaches it"
description: "`packages/store/lib/internal/deep.ts` `cleanupMembers` reaches its raw-member arm (`cleanupMember`'s `if (isMarked(member))` false arm, dist line of the `isMarked` test) only when a walked container holds a member that is neither an element store nor a nested container; a nested container whose members are all plain-object elements returns at `isStore` first, so rewriting a cleanup test's setup from raw members (`grid: [[1, 2]]`) to element members (`grid: [[{ n: 1 }]]`) silently drops that arm to zero — keep an explicit test with a raw or unmarked-function member plus a `spyCleanup` control."
tags: [store, tests, coverage, cleanupMembers, isMarked, raw-member, deep.js, istanbul, spyCleanup, setup-rewrite, contract-deviation, worker]
confirmed: 2026-12-21
---

# Why

The arm is covered by accident whenever a cleanup test happens to walk a container of raw
members, so nothing flags it as untested. A tests-only contract that rewrites such a test's
setup literals to spy on an element store inside the nested container (the natural way to make
"tears down element stores" observable) removes the only execution of the arm while the suite
stays green and the test count is unchanged — the only visible symptom is one branch in the
`All files` summary and a `dist/internal/deep.js` row appearing in the v8 table with a single
uncovered line. Read as a regression it sends the worker chasing source that did not change; it
is a coverage gap the contract's own delta caused, and the remedy is an explicit test of the
documented behavior (`cleanupMembers` JSDoc: "Raw members (including unmarked functions) are never
invoked"), disclosed on the coverage tick as a contract deviation (the count moves by one).

# Evidence

2026-12-21, worktree `../hellajs-wt/<whole-set-slug>/`, `packages/store` tests only, no `lib/`
change. Baseline `vp run coverage store`: 18 files, 207 tests, `All files` 99.41 / 97.5 / 100 /
100, `dist/internal/deep.js` at 100 % in every column (absent from the below-100 table). After
rewriting `collections.test.ts` "cleanup tears down element stores behind Map, Set, and nested
containers" to `grid: [[{ n: 1 }]]` with four `spyCleanup` trackers: same 207 tests, `Branches
97.19 % (312/321)`, new row `deep.js | 100 | 98.18 | 100 | 100 | 149`. Attribution:
`NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/store/tests --coverage
--coverage.include='packages/store/dist/internal/deep.js' --coverage.reporter=json
--coverage.reportsDirectory=.cache/<dir>` then per-arm counts from `branchMap`/`b` (both
string-keyed dicts in istanbul's `coverage-final.json`, not arrays): the `if` at dist
`deep.js` lines 149-151 (`if (isMarked(member)) { cleanupMembers(member); }`) read `[1, 0]` —
true arm once (the nested container recursed), false arm never — while the preceding
`if (isStore(member))` read `[5, 1]`; every other arm in the file hit (54/55).

Source read the same date: `cleanupMember` is
`if (isStore(member)) { member.$cleanup(); return; } if (isMarked(member)) { cleanupMembers(member); }`
— an element store returns before the `isMarked` test, so only a raw member (number, or an
unmarked function such as a `vi.fn()`) inside a walked container reaches the false arm;
`convertElement` passes functions and primitives through raw, and `deepCleanup` in
`lib/internal/create.ts` routes every settable function property into `cleanupMembers`.

Restore: one test appended to `collections.test.ts` —
`const raw = vi.fn(() => {}); const data = store({ grid: [[1, raw]], todos: [{ id: 1 }] });
const element = spyCleanup(data.todos.get(0)!); data.$cleanup();
expect(element).toHaveBeenCalledTimes(1); expect(raw).not.toHaveBeenCalled();`
— the `spyCleanup` element is the control that fails under a no-op `$cleanup`
(`Object.defineProperty(data, "$cleanup", { value: () => {}, ... })` → `Tests 1 failed | 18
passed (19)`, `expected "vi.fn()" to be called 1 times, but got 0 times`). After: the arm read
`[2, 2]`, `deep.js` 55/55 arms, `vp run coverage store` exit 0 at 208 tests with the coverage
table byte-identical to the baseline; `vp run lint` exit 0.
