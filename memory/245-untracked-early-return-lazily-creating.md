---
title: An untracked early-return in a lazily-creating getter un-covers the lazy arm
description: "Adding `if (currentValue === undefined) return <plain lookup>` ahead of a getter's lazy-create branch strips that branch of its only coverer: the untracked probes that used to reach it now take the early return, so a suite that covered the lazy arm through plain `x.has(v)` asserts shows a NEW uncovered range. A plan that reasons only about the new branch's two arms ('both already exercised') still ships a coverage regression against its own blank-column DoD. Read the coverage table's Uncovered column before and after, diff the two, and for every arm the early return bypasses add a test that reaches it from INSIDE an effect (first-ever probe of an absent value, then the add that must wake it)."
tags: [core, signalSet, coverage, lazy-create, early-return, untracked, uncovered-arm, has, plan-premise, worker, vp-run-coverage]
confirmed: 2026-12-13
---

# Why

A lazily-creating getter has two arms: "handle exists, read it" and "handle missing, create it
then read". When every probe creates the handle, an untracked `expect(x.has(v)).toBe(false)` assert
covers the create arm by accident. Short-circuiting the untracked case (a legitimate
allocation win: nothing outside a reactive context can observe the created signal) removes those
probes from the create arm. If no test probes a never-seen value from inside an effect, the create
arm is now dead to the suite and shows up as a new `Uncovered Line #s` range.

The trap is in the reasoning, not the code. "The change adds no scenario: both arms of the new
check are already reached" is true of the new `if` and silent about the old branch it bypasses.
The coverage gate catches it, but only after the worker has already declared the Tests task
complete against the plan's scenario list, so the fix arrives as a deviation from the contract
rather than a planned test.

# Evidence

2026-12-13. `packages/core/lib/signalSet.ts` `container.has`: before, `let handle =
membership.get(value); if (handle === undefined) { handle = signal(false); membership.set(value,
handle); } return handle();`. After, a leading `if (currentValue === undefined) return
live.has(value);` (with `import { currentValue } from "./internal/context"`). Coverage from
`vp run coverage core` (v8, dist line numbers), same suite plus the planned revive tests:

- Before the `has` change: `signalSet.js` uncovered `43` (the reconcile revive arm).
- After the `has` change, before adding a test: `signalSet.js` uncovered `90-91`, which in
  `packages/core/dist/signalSet.js` are `handle = signal(false);` and
  `membership.set(value, handle);` inside `container.has` (the revive arm at 43 was covered by the
  new test). `signalMap.js` left the table entirely.
- Every existing tracked `has` reader in `packages/core/tests/signalSet.test.ts` probed `"a"`,
  which is present from construction, so its membership signal already existed; the untracked
  asserts (`expect(tags.has("a")).toBe(false)`, `untracked(() => tags.has("a"))`) had been the
  only path into the create arm.
- Adding one test, `a has reader of a never-seen value wakes on its first add`
  (`effect(() => hasB(tags.has("b")))`, then `tags.add("b"); flush();`), returned the `Uncovered
  Line #s` column to blank for `signalSet.js`: `vp run coverage core` exit 0, 19 files / 171
  tests, 99.13% statements / 97.46% branches.

A fully-covered file is omitted from the per-file table under agents (`skipFull`), so "file absent
from the table" is the pass signal for a blank column, not a missing row to investigate.
