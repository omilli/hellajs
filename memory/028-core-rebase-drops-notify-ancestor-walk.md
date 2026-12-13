---
title: Core's alien-signals 3.2.1 rebase drops notify's ancestor walk; base queue ordering is the contract
description: The vendored `createReactiveSystem` port keeps alien-signals 3.2.1 machinery verbatim, but host `notify` deliberately omits the vendored ancestor walk — it reordered parent gates ahead of same-write direct subscribers and broke dom/ui suite behavior; parents order through their own dependency writes appending to the drain pass.
tags: [core, alien-signals, scheduler, propagation, queue, rebase]
confirmed: 2026-12-12
---

# Why

`@hellajs/core` vendors alien-signals 3.2.1's `createReactiveSystem` verbatim, but porting upstream `notify`'s ancestor walk (queueing armed parent effects and reversing the inserted span) breaks sibling suites. A parent effect (such as `dom`'s portal render gate or `headless`/`ui`'s exit-holding gate) gets queued at its child's notification position — consuming its `WATCHING` bit early — so a later same-propagation write to the parent's own dependency cannot re-notify it, and the gate's early queue slot runs (unmounting and disposing content effects) before same-write direct subscribers sitting later in the subscription list (e.g. `ui` combobox reopen left the held content node at `data-state="closed"`).

Base queue ordering is therefore the contract: host `notify` is append + `WATCHING` clear + `SIGNAL_DEPS`→`DIRTY` marking only — **no ancestor walk, no span reversal**. Parents order through their own dependency writes appending to the current drain pass (microtask-deferred via `scheduleFlush`, or synchronous `flush()`, with `draining` preventing nested flushes). Downstream `effect(fn, { separate: true })` (used by `@hellajs/dom`'s `registry.addEffect`) also relies on `notify` walking no ancestors so skipping the parent link changes nothing observable. Any future alien-signals version bump must re-derive host `notify` against the existing suite rather than porting upstream's walk.

# Evidence

- `packages/core/lib/internal/system.ts` (`createReactiveSystem`, `setSystemHost`) and `packages/core/LICENSE`: vendored alien-signals 3.2.1 graph machinery verbatim; host callbacks (`update`, `notify`, `unwatched`) bound at module init by `packages/core/lib/internal/scheduler.ts`.
- `packages/core/lib/internal/scheduler.ts` (`notify`, `unwatched`, `scheduleFlush`, `flush`, `executeEffect`): `notify` marks `SIGNAL_DEPS` effects `DIRTY`, appends to `effectQueue`, and clears `WATCHING` — no ancestor walk or span reversal; writes during a drain append to the same pass (`draining` guard, no nested flush).
- `packages/core/lib/effect.ts` (`effect`) and `packages/dom/lib/registry.ts` (`registry.addEffect`): `separate: true` omits the parent-effect link because `notify` walks no ancestors.
- `packages/core/lib/internal/execution.ts` (`updateComputed`), `packages/core/tests/effects.test.ts`, `packages/core/tests/deferred-flush.test.ts`, `packages/core/tests/flush.test.ts`, and `packages/core/tests/computed.test.ts`: the four host pins hold alongside base queue ordering — nested-effect accumulation (`unwatched` no-op on effects), cancel-out runs for `SIGNAL_DEPS` effects vs skip for computed-mediated effects, queue-intact abort with survivor recovery on next `flush()`, and throwing computeds re-marking `MUTABLE | DIRTY` to rethrow on every read.
- `packages/headless/lib/internal/exitMachine.ts` (`createExitMachine`), `packages/headless/lib/internal/openState.ts` (`createOpenState`), `packages/ui/tests/components/combobox/combobox.test.tsx`, `packages/dom/lib/Portal.ts` (`Portal`), and `packages/dom/tests/portal.test.tsx`: exit-holding overlay gate and portal lifecycle suites relying on this ordering.
- `packages/core/AGENTS.md` (Host layer `notify(effect)`).
