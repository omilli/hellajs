---
title: "Put flush() between a signal write and a same-line-block read that must show the effect's result"
description: "The core signal setter stages pendingValue, propagates, and schedules one microtask drain via scheduleFlush(); nothing runs synchronously on a write and no batch primitive exists, so a read on the line after a write still sees the pre-write effect state (the signal's own getter value IS fresh) until flush() or a microtask hop; a doc comment claiming an effect-driven result on that line is false without flush()."
tags: [core, signal, scheduler, scheduleFlush, microtask, flush, effect, docs, comments, probe]
confirmed: 2026-12-13
---

# Why

A doc example that shows an effect-driven result on the line after a write needs the effect to have run by then. It has not: the setter equality-gates against `pendingValue`, marks the node dirty, propagates to subscribers, and schedules a single microtask to drain effects. Nothing runs per write. The guide's rule ("a log appears only after `flush()` or at the end of the synchronous code") describes this; believing writes flush immediately led to a probe where the read after a key change printed the previous user, and the example needed an explicit `flush()` (imported and linked on first mention) before the read.

Two distinct facts, often conflated:

- **The signal's own value is fresh synchronously.** The getter commits the staged write (`updateSignal`) on read, so `s()` right after `s(2)` returns `2`, and a `computed` over it re-evaluates on read. What lags is everything an **effect** produces, plus state an effect writes (resource loading flags, DOM mutations).
- **Same-tick writes coalesce into one effect run, never one run per write.** `visible(false); visible(true)` runs a signals-only effect once, with the final value (`true`); it never observes `false`. The `pendingValue` gate decides only whether each write propagates at all: a write equal to the previous write's staged value is skipped outright. A cancel-out pair on a `computed`-mediated effect runs zero times.

# Evidence

`packages/core/lib/signal.ts` setter: `signalNode.pendingValue = value as T; signalNode.flags = MUTABLE | DIRTY;` then, when `subs !== undefined`, `propagate(subs, false); // Notify all subscribers` and `scheduleFlush(); // Effects drain once at the microtask boundary` on consecutive lines; getter: `rf & DIRTY && updateSignal(signalNode) && subs !== undefined && shallowPropagate(subs)`. `packages/core/lib/internal/scheduler.ts` `scheduleFlush`: `if (flushScheduled || draining) return; flushScheduled = true; queueMicrotask(() => { flushScheduled = false; ... flush(); })`. No `batchDepth` symbol under `packages/core/lib` (`rg -n batchDepth packages/core/lib` empty; the batch primitive was removed in commit `2fd9a891`, 2026-11-12). Guide rule: `guides/docs.md` "Confirm output comments by running the block" ("a log appears only after `flush()` or at the end of the synchronous code"). Tests pinning the coalescing: `packages/core/tests/deferred-flush.test.ts` ("a write does not run effects synchronously; one microtask hop drains once", "a cancel-out pair in one tick still runs a signals-only effect once", "a cancel-out pair in one tick skips a computed-mediated effect").

Node probes 2026-12-13 against `packages/core/dist` and `packages/resource/dist` (built 2026-12-08, newer than the cited `lib/` sources; resource probe stubs `window` with `addEventListener`/`removeEventListener` no-ops since `resourceCache.js` registers an `online` listener at import):

- Core: `s(2); console.log(s(), doubled())` printed `2 4` with the effect run list empty; after `flush()` the list held `[2]`. `visible(false); visible(true); flush()` ran a signals-only effect once (`show=true`) and a `computed`-mediated effect zero times. `s(2); s(2)` ran once, `s(3); s(4)` ran once with `4`, `t(10); t(10)` over an initial `10` ran zero times.
- Resource (`key: userId, refetchOnKeyChange: true, keepPreviousData: false`, after `await user.fetch()` landed user 1): `userId(2); console.log(user.data()?.id, user.isLoading())` printed `1 false`; after `await Promise.resolve()` printed `undefined true`; `userId(3); flush();` then the same read printed `undefined true` synchronously. The documented example lives in `packages/resource/docs/api/resource.mdx` (Keep Previous Data) with the `flush()` call present.
