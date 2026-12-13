---
title: Avoid hooked-node effect reruns between dynamic insertion and the afterMount drain
description: "Dynamically inserted hooked nodes receive afterMount asynchronously via the mount-queue drain, so any registry.addEffect rerun on that node before processMountQueue runs lets runEffectHooks lazily set state.isMounted = true and permanently skips afterMount; coalesce writes in one turn (avoid mid-turn flush(), same-pass sibling writes, or pre-queued microtask writes), and never rely on JSX attribute order or handler write order."
tags: [dom, hooks, afterMount, reactive-attrs, flush, microtask, compiler, headless]
confirmed: 2026-12-13
---
# Why

Dynamically inserted hooked nodes (such as conditional regions in `packages/dom/lib/internal/render.ts` `runReactiveChild` calling `actualParent.insertBefore`, or `ForEach`/dynamic insertions into an observed container) DO receive `hook:afterMount`, delivered asynchronously through the scoped `MutationObserver` additions loop (`packages/dom/lib/internal/queue.ts` `ensureContainerObserver` calling `collectAddedNode` → `packages/dom/lib/features/hooks.ts` `collectAdded` → `scheduleDrain` → `queueMicrotask(processMountQueue)` — two microtasks after insertion; `Portal` remote targets call `queueMountWalk` directly for a one-microtask drain).

`isMountInFlight()` (`beginMountPhase`/`endMountPhase` in `packages/dom/lib/internal/queue.ts`) only brackets `mount()`/`hydrate()` initial attachment (`packages/dom/lib/internal/handle.ts` `createMountHandle` `attach`), not dynamic insertions or `flush()`. Between a dynamically inserted node's DOM insertion and `processMountQueue` draining, `el.isConnected` is `true`, `state.isMounted` is `false`, `state.hooks` is set, and `isMountInFlight()` is `false`. If any `registry.addEffect` effect on that node (`prop`, `text`, `child`, `$ref.attr`/`text`, or direct `registry.addEffect`) reruns inside that window, `runEffectHooks` (`packages/dom/lib/features/hooks.ts`) executes its lazy check `(!isMountInFlight() && (state.isMounted = el.isConnected))`, setting `state.isMounted = true` (and firing `beforeUpdate`/`afterUpdate`). When `processMountQueue` then runs, its idempotence guard (`if (state.isMounted) return`) skips `afterMount` permanently and silently.

What triggers this window under microtask-deferred effect flushing (`packages/core/lib/signal.ts` → `packages/core/lib/internal/scheduler.ts` `scheduleFlush`):
- Calling `flush()` between a mount-driving write and a write to a signal read by an effect on the hooked node (`show(true); flush(); attr(next);` — even without a second `flush()`, because `attr(next)` queues a `scheduleFlush` microtask ahead of the `processMountQueue` microtask scheduled inside the `MutationObserver` callback).
- Another effect in the same `flush()` pass writing a signal read by an effect on the newly inserted hooked node (`flush()`'s `while (queueIndex < queuedLength)` loop drains newly queued effects synchronously in the same pass, before the `MutationObserver` callback runs).
- A pre-queued microtask (`queueMicrotask` / settled `Promise.then`) executing before the `MutationObserver` callback and writing a signal read by an effect on the hooked node (its `scheduleFlush` microtask lands ahead of `processMountQueue`).

What does NOT trigger it and what is NOT a fix:
- Consecutive synchronous signal writes in the same handler (`show(true); attr(next);` vs `attr(next); show(true);`) coalesce into one microtask flush; neither order triggers a synchronous region rebuild or cancels `afterMount`.
- JSX attribute order is inert: `plugins/compiler/src/processors/attributes.mjs` (`processAttributes`) and `plugins/compiler/src/builders/imperative.mjs` (`walkNode`) bucket and emit all `attrs.props` (including spreads) before `attrs.on`, `attrs.e`, `attrs.hooks`, and `attrs.error` regardless of source order.
- Imperative registration order (`registry.addHook` before `registry.addEffect`) does not prevent the cancellation either, because `runEffectHooks` still sets `state.isMounted = el.isConnected` on any post-insert rerun before `processMountQueue`.

# Evidence

- `packages/dom/lib/features/hooks.ts`: `collectAdded`, `queueMountWalk`, `scheduleDrain`, `processMountQueue` (`if (state.isMounted) return; state.isMounted = true; if (state.hooks) runHooks(n, "afterMount", state)`), `runEffectHooks` (`state.hooks && (state.isMounted || (!isMountInFlight() && (state.isMounted = el.isConnected)))`).
- `packages/dom/lib/internal/queue.ts`: `ensureContainerObserver` (`addedNodes` calling `collectAddedNode`), `beginMountPhase`/`endMountPhase`/`isMountInFlight`.
- `packages/dom/lib/internal/handle.ts`: `createMountHandle` (`attach` is the sole caller of `beginMountPhase`/`endMountPhase`).
- `packages/dom/lib/registry.ts` (`registry.addEffect` wrapping bodies in `runEffectHooks` when `hooksFeatureActive`), `packages/dom/lib/runtime.ts` (`prop`/`text`/`child`), `packages/dom/lib/internal/render.ts` (`runReactiveChild`), `packages/dom/lib/Portal.ts` (`queueMountWalk`).
- `packages/core/lib/signal.ts` and `packages/core/lib/internal/scheduler.ts`: `signal` setter calls `propagate` + `scheduleFlush` (microtask-deferred coalescing); `flush()` drains queued effects appended during the active pass in `while (queueIndex < queuedLength)`.
- `plugins/compiler/src/processors/attributes.mjs` (`processAttributes`) and `plugins/compiler/src/builders/imperative.mjs` (`walkNode`), corroborated by `packages/headless/lib/tabs.tsx` compiling to `packages/headless/dist/tabs.js` (`Object.keys(attrs).forEach(...)` emitted before `_hellaHook(_hellaRoot, "afterMount", ...)`).
- Vitest probe against built `packages/dom/dist` + `packages/core/dist` (7/7 passing): consecutive synchronous writes in either order fire `afterMount` once; an intervening `flush()` (with or without a second `flush()`), a same-pass sibling effect write, a pre-queued `queueMicrotask` write, and imperative `addHook`-before-`addEffect` with a post-insert rerun all cancel `afterMount` (0 calls) while firing `beforeUpdate`.
