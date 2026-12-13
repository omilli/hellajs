---
title: Treat a read-then-write effect as a loop once another reader exists
description: "An effect that reads a signal and then writes it in the same run does not re-run at once, but as soon as any other effect reads that signal the pair loops forever (the effect queue grows until a RangeError), in either creation order; only the no-other-reader case settles, with one re-run per outside write."
tags: [core, effect, self-write, loop, accuracy]
confirmed: 2026-12-13
---
# Why

A doc or package note claiming a self-write "runs at most twice, then stabilizes" holds only while nothing else reads the signal. In a UI something always renders the value, so the pattern is an infinite loop inside a single `flush()` drain (each effect appends the other onto `effectQueue` while `draining` is true, blocking the event loop until `RangeError: Invalid array length`), and the reader takes the blame for a hang. The pinned test covers the no-reader case alone, so green coverage hides it.

# Evidence

- Source (`packages/core/lib/signal.ts`, `packages/core/lib/internal/system.ts`, `packages/core/lib/internal/scheduler.ts`): a mid-run self-write hits `propagate`'s `RECURSED_CHECK` arm and marks `self` `RECURSED | PENDING` without notifying it, leaving `self` armed (`WATCHING`) once `RECURSED_CHECK` clears; when another reader calls `count()`, the getter's `updateSignal` commits the staged write and `shallowPropagate` calls `notify(self)`, appending `self` to `effectQueue`. Inside `flush()`, `self` writes and `propagate` calls `notify(reader)` on the same `while (queueIndex < queuedLength)` pass (`scheduleFlush` no-ops while `draining` is true), so the pair alternates and grows `effectQueue` without bound.
- Scratch repro against `packages/core/dist` (2026-12-13, Node v26.5.0): `const reader = effect(() => count()); const self = effect(() => count(count() + 1));` throws `RangeError: Invalid array length` from `notify` in `packages/core/dist/internal/scheduler.js` during the single microtask `flush()`, before a 5ms timer can fire; the same overflow occurs with the two effects created in the opposite order and when `reader` reads `count()` through a `computed`.
- Without the reader (2026-12-13, Node v26.5.0 against `packages/core/dist`): `effect(() => count(count() + 1))` runs once at creation (a bare `flush()` before any read does not re-run it) and once more after `count(9); flush()` (another bare `flush()` before reading does not re-run it), whereas a plain read of `count()` commits the staged write via `updateSignal` + `shallowPropagate` and calls `notify(self)` (without calling `scheduleFlush`), queuing one more run for the pending microtask or next `flush()`.
- `packages/core/tests/propagation.test.ts` `"effect writing a signal it reads stabilizes without looping"` asserts only the no-reader case; `packages/core/AGENTS.md` ("Self-writes do not infinite-loop") still carries the no-reader "runs at most twice" claim, while `packages/core/docs/api/effect.mdx` ("Writing a Signal It Reads") documents that any other reader makes the effect loop.
