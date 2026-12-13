---
title: Characterize external libs from the shipped release channel, not the repo default branch
description: When citing a competitor or reference library's behavior, read the source at the npm dist-tag ref consumers actually install rather than the repo default branch, because default branches diverge from shipped release channels.
tags: [discovery, external-libs, solid, angular, auto-batching, signals]
confirmed: 2026-12-12
---

# Why

Asserting a library's model from its repo's default branch — or from a stale docstring without reading the shipped implementation — can be flat wrong. Default branches lag behind new release channels (when `solidjs/solid@main` still held 1.x while `next` shipped v2) or run ahead of `latest` with unreleased commits, and multi-channel packages ship different architectures across dist-tags:

- **Solid (`solid-js`)**: `latest` (`2.0.5`) depends on `@solidjs/signals@^2.0.5` (`packages/signals/src/core/scheduler.ts`), which is microtask-scheduled: `schedule()` calls `queueMicrotask(flush)` behind a `scheduled` flag when `!syncDepth && !globalQueue._running`, with `flush()` (sync drain) and `flush(fn)` (sync scope via `syncDepth`) as escape hatches. The 1.x synchronous engine (`packages/solid/src/reactive/signal.ts`, `batch(fn)` → `runUpdates(fn, false)`) lives on the `1.x` branch (`v1-latest: 1.9.20`) and no longer exists on `main`, while `main` carries commits past `2.0.5`.
- **Angular (`@angular/core`)**: `latest` (`22.3.3`) ships alongside `next` (`22.4.0-next.1`) and LTS channels (`v21-lts`, `v20-lts`). Reading the shipped `v22.3.3` implementation — rather than trusting an older stale docstring on `ZoneAwareEffectScheduler` that claimed microtask flushing — shows that both `ROOT_EFFECT_NODE` and `VIEW_EFFECT_NODE` notify `ChangeDetectionScheduler` (`ChangeDetectionSchedulerImpl.notify` uses `scheduleCallbackWithRafRace`, switching to `scheduleCallbackWithMicrotask` only after a tick in the same event loop). `ApplicationRef.synchronizeOnce()` flushes `ZoneAwareEffectScheduler` (root effects) first, then refreshes dirty views (`runEffectsInView(lView)`). Only the internal `ɵEffectScheduler` DI token and `TestBed.flushEffects()` are exported for manual flushing.

Grounding a design decision on a default-branch file or stale comment produces wrong claims that require a full re-read at the published dist-tag ref.

# Evidence

- `curl https://registry.npmjs.org/solid-js` → `dist-tags`: `latest` `2.0.5`, `v1-latest` `1.9.20`, `next` `2.0.0-rc.23`, `beta` `1.10.0-beta.0`; `@solidjs/signals` → `latest` `2.0.5`, `next` `2.0.0-rc.23` (checked 2026-12-12).
- Tag `solid-js@2.0.5`, `packages/signals/src/core/scheduler.ts` (and published `@solidjs/signals@2.0.5` tarball `dist/prod/core/scheduler.js`): `schedule()` guards on `scheduled`, then `if (!syncDepth && !globalQueue._running) { queueMicrotask(flush); }`; `flush()` docstring: "Reactive updates are normally batched onto the microtask queue... Pass a callback when the writes themselves should bypass microtask scheduling and drain synchronously when the callback returns."
- Branch `solidjs/solid@1.x` (`1.9.20`), `packages/solid/src/reactive/signal.ts`: `export function batch<T>(fn: Accessor<T>): T { return runUpdates(fn, false) as T; }`; same path returns HTTP 404 on `solidjs/solid@main`.
- `curl https://registry.npmjs.org/@angular/core` → `dist-tags`: `latest` `22.3.3`, `next` `22.4.0-next.1`, `v21-lts` `21.2.27`, `v20-lts` `20.3.36` (checked 2026-12-12).
- Tag `angular/angular@v22.3.3`: `packages/core/src/render3/reactivity/root_effect_scheduler.ts` (`ZoneAwareEffectScheduler`: "Queues effects per zone. Root effects run when `flush()` is called from `ApplicationRef`'s synchronization, before views are refreshed"); `packages/core/src/render3/reactivity/effect.ts` (`ROOT_EFFECT_NODE` and `VIEW_EFFECT_NODE` both call `this.notifier.notify(...)`); `packages/core/src/change_detection/scheduling/zoneless_scheduling_impl.ts` (`scheduleCallbackWithRafRace` / `scheduleCallbackWithMicrotask`); `packages/core/src/application/application_ref.ts` (`synchronizeOnce()` calls `this.rootEffectScheduler.flush()` before refreshing views); `packages/core/src/render3/instructions/change_detection.ts` (`runEffectsInView(lView)`); published `@angular/core@22.3.3` tarball `types/core.d.ts` (`EffectScheduler as ɵEffectScheduler`) and `types/testing.d.ts` (`flushEffects()`).
