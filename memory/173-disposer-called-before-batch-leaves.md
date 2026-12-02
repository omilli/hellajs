---
title: A disposer called before the batch leaves the queued effect inert
description: "With the microtask-deferred flush, an effect queued by a write and then disposed synchronously (cleanup() or a scope's dispose() before the microtask boundary) never runs: disposeEffect sets flags to NONE and unlinks deps, and executeEffect re-arms a dequeued effect only when deps is defined, so a doc comment or test expecting the queued run to log after dispose() is wrong."
tags: [core, effect, dispose, scheduler, deferred-flush, queue, docs, accuracy, probe-d]
confirmed: 2026-12-02
---

# Why

Deferred flushing moves every effect re-run to the microtask boundary, so a write followed synchronously by `dispose()` (the effect's returned cleanup, or a `scope()` cleanup) leaves an effect in two states at once: queued by `notify`, and disposed by the time the drain reaches it. The drain does not skip it explicitly; it dequeues it and calls `executeEffect`, which finds neither DIRTY nor PENDING (the flags word was reset to `NONE`) and falls to the "validated clean" arm, whose re-arm is conditional on `effect.deps !== undefined`. `disposeEffect` unlinked every dep, so `deps` is `undefined`, the effect is not re-armed, and its function never runs. Nothing logs, and the queue slot is cleared.

Doc examples get this wrong in a predictable way: `query('hella'); // Logs: "Query: hella"` followed by `dispose()` claims a log line that never appears, because `dispose()` runs before the batch. The same shape with a timer cleanup (`active(false); // The interval is cleared, and the re-run returns nothing` then `cleanup()`) attributes the clearing to a re-run that never happens; the disposal's own cleanup call is what cleared it. The honest form inserts `flush()` between the write and the dispose so the re-run (and its log, or its cleanup) happens on the page.

# Evidence

`packages/core/lib/internal/scheduler.ts`: `flush` dequeues every entry and calls `executeEffect(effect, effect.flags)`; `executeEffect` runs the body only under `flags & DIRTY || (flags & PENDING && checkDirty(...))`, and its fall-through re-arms with `effect.deps !== undefined && (effect.flags = WATCHING | (flags & SIGNAL_DEPS))`. `disposeEffect` in the same file: `effect.cleanup?.()`, unlinks `deps` to `undefined`, sets `effect.flags = NONE`. `packages/core/lib/scope.ts`: the returned cleanup calls each collected disposer once and clears the set.

Executed 2026-12-01 against `packages/core/dist` under node: a scope with two effects logging `query()`, then `query('hella'); dispose(); query('js');` with no `flush()` printed only the two initial runs (`Query: `, `Results for: `); with `flush();` inserted after the write it printed `Query: hella` and `Results for: hella` before the dispose and nothing after. An instrumented `setInterval`/`clearInterval` probe on the timer shape recorded one `setInterval` and one `clearInterval` (the disposal's), none from a re-run, when no `flush()` preceded the dispose.
