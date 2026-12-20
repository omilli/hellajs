---
title: Tick a base-moved DoD count against its stated invariant, not the authored constant
description: "A task contract's DoD that quotes an absolute suite count (`Tests 167 passed (167)`) fits no implementation once commits land on the base between authoring and execution; read the count off the pre-edit baseline run, attribute the shift with `git log --since=<authoring date> -- <test dir>` plus a per-commit `test(` count, and when the DoD states the invariant (`no test added or removed`) tick against it with both numbers cited, routing the stale constant back as a factual fix; a coverage-table constant has the same shape one level down — the invariant is the named ARM closing, read from the istanbul JSON (`branchMap` + `b`), never the text cell, which stays listed when a second zero arm shares the line"
tags: [worker, dod, baseline, test-count, base-drift, tick, vitest, git, coverage, co-located-arm, istanbul-json, uncovered-column]
confirmed: 2026-12-21
---

# Why

A DoD that quotes an absolute measurement (a suite's test count, a coverage row) is evidence
for an invariant, and the evidence has a shelf life: contracts execute after sibling work lands,
so the base at execution is rarely the base at authoring. Read literally, the stale constant
parses as a wrong premise (leave every box unticked) or a wrong contract (return to plan), and
either reading fails an unattended run whose only defect is a number. The invariant is the
check, verified three ways: the pre-edit baseline run inside the fresh worktree already prints
the moved count; the diff adds and removes zero `test(`/`it(` lines; the post-edit run prints
the same count as the baseline. A tick note then states both numbers and the commits that moved
them.

The same reading applies when the constant contradicts the contract's own delta rather than the
base: an `rg` line-count DoD authored as `prints 1 line` reads 2 when the verbatim-transcribed
test body names the token twice (the write and the expected order). Count the matches inside the
single transcribed block before judging: when every match sits in that one block, the invariant
(the scenario lands exactly once, baseline none) holds and the authored count is the defect. A
coverage-table constant drifts the same way with every lib edit between authoring and execution
(dist line numbers shift, an arm can vanish outright), so tick the stated invariant against the
baseline and post-edit readings, not the quoted numbers. Where the invariant itself is phrased as
a line-level reading (`the cell blank for each named file`, `the list two entries shorter`),
restate it at arm level before judging: the text `Uncovered Line #s` column lists branch-gap
LINES, so a second zero arm co-located on the same line keeps the line listed after the named
arm closes, and a one-line `if (x) y = a ?? b` holds two independent gaps. Read `branchMap` and
`b` from the istanbul JSON of the same suite: every arm the contract names off zero, the branch
total moved by the contracted count, and still-listed lines holding only arms that were already
zero at baseline means the named behavior is pinned and the line-level constant is the defect —
tick with both readings disclosed, and route the constant and the residual arms back.

A drifted count can also widen the move set. When a delta enumerates N items to relocate and
the base added an (N+1)th after authoring, the set-clearing invariant (`rg 'X|Y' <source>`
prints nothing) is the stronger statement: move the unnamed item too, verbatim, into the same
natural home, and route the count constant (`prints N`) back as the defect. Deleting the extra
item drops a unique scenario; leaving it in the source file fails the invariant.

# Evidence

2026-12-14, component worktree cut from `v2` at `ca40f951` for a test-only edit under
`packages/core/tests/`. The contract's coverage DoD read `Tests 167 passed (167)` (authored
2026-12-08). Pre-edit `vp run coverage core` printed `Test Files 19 passed (19)` and
`Tests 182 passed (182)` at 99.14 % stmts / 97.53 % branches.
`git log --since=2026-12-08 --format='%h %s' -- packages/core/tests/` listed four commits, all
2026-12-14: `83428f01` (computed equals on every evaluation), `776f0630` (dispose every effect
and scope cleanup before a throwing cleanup rethrows), `d66e13b4` (signalMap entry handle typed
read-only), `f8ff8042` (reactive-core audit nit sweep). Counting `^\s*(test|it)\(` per commit
gave 172, 177, 178, 182. Post-edit: `Tests 182 passed (182)`,
`git diff -U0 | rg '^[+-].*\b(test|it)\('` empty, `vp run lint` exit 0. Ticked with the measured
182, the authored 167, and the four commits cited in the note.

Re-verified 2026-12-14 in `packages/core/tests`: `rg -n 'writer:end' packages/core/tests/flush.test.ts`
printed 2 lines (the `order.push` line and the `toEqual` order pin, both inside the one new test;
`rg -c` per file 2; baseline 0) against a DoD reading `prints 1 line`. The same run's `vp run
coverage core` baseline table read `signalArray.js 99` for an authored `97,158` and
`internal/scheduler.js 36,90` for an authored `27,81`: the same arms (`deleteCount === void 0`,
`depsTail !== void 0`, `if (draining) return`), shifted by lib commits landed after authoring,
and the `nodeAt` ternary arm no longer exists (`container.nodeAt = (i) => nodes[i]`). After the
edit the stated invariant held: both rows absent from the agent-run table (`skipFull`), only
`system.js 81` remaining; `Tests 190 passed (190)` against a 182 baseline with 8 `test(` lines
added and 0 removed.

A removal probe over-matches the same way. `rg -n -e 'Multiple dispose calls safe' -e
'expect\\(\\(\\) => dispose\\(\\)\\)\\.not\\.toThrow\\(\\)' packages/core/tests/scope.test.ts`, authored
as `prints nothing (baselines 1 + 1)`, printed one line after the edit: the comment probe hit
nothing, but the assertion pattern landed a second time in `a scope disposer that threw stays
idempotent` (`776f0630`, after authoring) — a different test's real pin, not the duplicate tail.
Scope the probe to the named test's body before judging (an `awk` range from the `test("<name>"`
line to its closing `});`: 1 at HEAD, 0 after) and leave the sibling's occurrence alone.
A bare test-name probe over-matches the same way when one name is a strict
prefix of another's (`uses item.id as fallback key` inside `uses item.id as
fallback key for non-HellaNode use return`): even the header-anchored form
counts both headers, so close the name with its delimiter —
`rg -c -F 'test("<name>", '` — and the sibling stops counting. Per-file
`Tests` counts drift twice over in a shared carrier: authored `19 / 17 / 16` read `21 / 20 / 18`
where base commits and a sibling unit's uncommitted tests both added to the same files —
attributing each delta (base `git log`, then `git diff --cached` / `git diff` per file) before
ticking against the stated invariant (`+2 per collection file`).

Re-verified 2026-12-15 in `packages/dom/tests`: `rg -c '^\s*test\(' packages/dom/tests/hydrate-foreach.test.tsx`
printed 17 at baseline against an authored 16, and `rg -c 'Lazy|Portal'` 19 against 16;
`git log -S'renders the loaded content after the adopted Lazy server node moved out of the region' -- packages/dom/tests/hydrate-foreach.test.tsx`
attributed the extra Lazy adoption test to `20694478` (2026-12-15, after authoring). With all
five Lazy tests moved to a new `hydrate-lazy.test.tsx` and the Portal test to `portal.test.tsx`,
the invariant held post-edit: `hydrate-foreach` 11 tests and zero `Lazy|Portal` lines,
`hydrate-lazy` 5, each moved name matching exactly once under `packages/dom/tests`,
`vp run coverage dom` exit 0 (53 files, 526 tests).

Re-verified 2026-12-20 in `packages/resource/tests` (a shared-helper extraction over 14 test
files, executed on a carrier re-cut onto a base two commits newer than the contract): run every
pinned probe for its baseline before editing, because three probe defects then read as data.
(a) A removal probe whose pattern survives inside the contract's own mandated helper body:
`rg -c -U 'effect\(\(\) => \{\n\s+r\.(status|data)\(\);\n\s+\}\);' packages/resource/tests`
printed `helpers.ts:1` after the edit (the `trackStatus` body is that exact call), and the
cache-priming probe `cacheTime: 60000 \}\);\n\s+\w+\.fetch\(\{ force: true \}\);\n\s+await delay\(20\);`
over `collision.test.ts` printed the `cached` factory's own three lines plus the one copy the
test `LRU eviction is global across fetcher scopes` keeps: judge scoped to everything but the
helper bodies and cite both readings. (b) A count taken from a probe looser than the prose's
shape: `\w+\.fetch` matched a second resource's creation line followed by the first resource's
fetch, so the authored 11 sat above the 3 literal same-resource preambles and below the 16
same-shape ones (`fetch({ force: true }); await delay(20);` pairs minus the reserved copies);
converting only the probe's match set left every two-resource test half-refactored, so convert
the census the prose names, bind the resource only where a later line reads it (an unused
`const rA` is a new `no-unused-vars` finding), and route the constants back. (c) Defective
probe syntax reads as a plausible baseline: `rg -n 'restoreVisibility\(originalVisibility\)'`
(regex mode, bare parentheses are groups) printed nothing in every state where `-F` prints the
two call sites, and `if \([^)]*\) break;` cannot span a call-bearing condition
(`r.status() === "success"`), so a loop probe printed 5 and 2 where
`rg -c 'for \(let (i|__i) = 0'` printed 11 and 4.

Re-verified 2026-12-21 in a whole-set carrier, a tests-only delta of seven tests closing five named dist
arms. Authored coverage DoD: the `Uncovered Line #s` cell blank for `dist/internal/scroll.js`
(baseline `35-37`), blank for `dist/internal/match.js` (`108`) and `dist/href.js` (`7`), and
`dist/internal/resolve.js` losing two entries (baseline `38,48,93,197,257`). Post-edit table:
`match.js` and `href.js` rows gone, `scroll.js` `35`, `resolve.js` `48,93,197,257` (one entry
lost); branches 414/426 to 419/426 (+5, the arithmetic the contract states for the seven
scenarios). The istanbul JSON of the same suite (`vp test packages/router/tests --coverage
--coverage.reporter=json --coverage.reportsDirectory=.cache/<dir>` with the gate's include flags)
read the arms: `scroll.js` L37 `savedPosition ?? null` `[5,1]`, `match.js` L108 `[1,61]`,
`href.js` L7 `[1,2]`, `resolve.js` L38 `[1,1]` and L257 `if (segmentMeta)` `[7,1]` — every named
arm off zero. The two still-listed lines held other zero arms, zero at baseline too:
`scroll.js` L35 `if` `[16,0]` (the `else if (isFunction(behavior))` false arm, unreachable through
the typed `ScrollBehavior` union) and `resolve.js` L257 `binary-expr` `[7,0]` (`routeMeta ?? {}`
on `if (segmentMeta) routeMeta = { ...routeMeta ?? {}, ...segmentMeta }`). Ticked against the arm
invariant with the cell readings disclosed in the note; the line-level constants and the two
residual arms routed back for a factual fix.
