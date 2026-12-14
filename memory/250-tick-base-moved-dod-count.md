---
title: Tick a base-moved DoD count against its stated invariant, not the authored constant
description: "A task contract's DoD that quotes an absolute suite count (`Tests 167 passed (167)`) fits no implementation once commits land on the base between authoring and execution; read the count off the pre-edit baseline run, attribute the shift with `git log --since=<authoring date> -- <test dir>` plus a per-commit `test(` count, and when the DoD states the invariant (`no test added or removed`) tick against it with both numbers cited, routing the stale constant back as a factual fix"
tags: [worker, dod, baseline, test-count, base-drift, tick, vitest, git, coverage]
confirmed: 2026-12-14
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
(dist line numbers shift, an arm can vanish outright), so tick the stated invariant (the cell
blank for each named file) against the baseline and post-edit readings, not the quoted numbers.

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
line to its closing `});`: 1 at HEAD, 0 after) and leave the sibling's occurrence alone. Per-file
`Tests` counts drift twice over in a shared carrier: authored `19 / 17 / 16` read `21 / 20 / 18`
where base commits and a sibling unit's uncommitted tests both added to the same files —
attributing each delta (base `git log`, then `git diff --cached` / `git diff` per file) before
ticking against the stated invariant (`+2 per collection file`).

