---
title: "Signal writes schedule effects on a microtask; a synchronous read after a write sees the pre-change state until flush()"
description: "The core signal setter calls propagate then scheduleFlush(), which drains effect re-runs once at the microtask boundary; nothing flushes synchronously on a write and no batchDepth exists, so a read on the line after a write still sees the previous derived state, and a doc comment that claims the post-write result on that line is false unless flush() runs between them."
tags: [core, signal, scheduler, scheduleFlush, microtask, flush, effect, docs, comments, probe]
confirmed: 2026-12-02
---

# Why

Writing a doc example that shows the result of a reactive update on the line after the write needs the write to have propagated by then. It has not: the setter equality-gates on `pendingValue`, marks the node dirty, propagates to subscribers, and schedules a single microtask to drain effects. A synchronous `console.log` on the next line reads the old computed value and the old flags. The guide's own rule ("a log appears only after `flush()` or at the end of the synchronous code") describes this; an earlier belief that writes flush immediately outside a batch led to a probe where the post-key-change read printed the previous user, and the example needed an explicit `flush()` (imported and linked on first mention) before the read. The pendingValue gate still holds: two writes in one tick compare against the previous write's staged value, so `visible(false); visible(true)` runs both branches.

# Evidence

`packages/core/lib/signal.ts` setter: `propagate(subs, false); scheduleFlush(); // Effects drain once at the microtask boundary`; `packages/core/lib/internal/scheduler.ts scheduleFlush`: `flushScheduled = true; queueMicrotask(() => { flushScheduled = false; ... flush(); })`; no `batchDepth` symbol in `scheduler.ts` or `signal.ts` (`rg -n batchDepth packages/core/lib` empty). 2026-12-02, worktree `../hellajs-wt/plans-code-examples`, node probe against `packages/resource/dist`: after `await user.fetch()` landed user 1, `userId(2); console.log(user.data()?.id, user.isLoading())` printed `1 false`; the same read after `await Promise.resolve()` printed `undefined true`; with `flush()` between the write and the read it printed `undefined true` synchronously.
