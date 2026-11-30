---
title: Treat a read-then-write effect as a loop once another reader exists
description: "An effect that reads a signal and then writes it in the same run does not re-run at once, but as soon as any other effect reads that signal the pair loops forever (the effect queue grows until a RangeError), in either creation order; only the no-other-reader case settles, with one re-run per outside write."
tags: [core, effect, self-write, loop, accuracy]
confirmed: 2026-11-26
---
# Why

A doc or package note claiming a self-write "runs at most twice, then stabilizes" holds only while nothing else reads the signal. In a UI something always renders the value, so the pattern is an infinite loop across drains, one run per drain, and the reader takes the blame for a hang. The pinned test covers the no-reader case alone, so green coverage hides it.

# Evidence

- Scratch repro against `packages/core/dist` (2026-11-26, Node 26.5.0): `const reader = effect(() => count()); const self = effect(() => count(count() + 1));` throws `RangeError: Invalid array length` from `notify` in `dist/internal/scheduler.js` (the effect queue grows without bound) before a 5ms timer can fire; the same overflow occurs with the two effects created in the opposite order.
- Without the reader: `effect(() => count(count() + 1))` runs once at creation (`count()` is 1), once more after `count(9); flush()` (10), and not at all on a further bare `flush()`; a plain read of `count()` commits the staged write and queues one more run.
- `packages/core/tests/propagation.test.ts` "effect writing a signal it reads stabilizes without looping" asserts only the no-reader case.
