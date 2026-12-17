---
title: "Route error category claims by dispatch path: events, update hooks, and Suspense carry a category-only config; reactive children, attributes, beforeMount, and render do not"
description: "Before writing or correcting a claim about error:category in @hellajs/dom docs or skills, enumerate every dispatchError call site: context.config is the category-only element's own config only where the site passes resolveErrorConfig(...) (on:/e: handler errors, hook:beforeUpdate/afterUpdate errors, a Suspense async rejection); every other site passes getBoundaryConfig(findBoundary(...)) or no config (reactive child on mount or hydrate, reactive attribute effect, hook:beforeMount, component render), so the handler sees the nearest boundary's config or undefined there"
tags: [dom, errors, error:category, onError, resolveErrorConfig, getBoundaryConfig, findBoundary, boundary, Suspense, hooks, docs, probe]
confirmed: 2026-12-15
---

# Why

`@hellajs/dom` resolves `context.config` two ways, and which one a dispatch site uses decides whether an element carrying only `error:category` is visible to the handler. Generalizing from one site produces a false sentence in either direction: "a category-only element's category reaches the handler" (true only on the `resolveErrorConfig` sites) or "it reaches the handler only for event handlers" (false: the update hooks and the Suspense rejection use `resolveErrorConfig` too). Both forms appeared in the dom docs and in a `dom-best-practices` rule, and a doc audit's correction repeated the over-claim in the second direction. A reader who branches on `context.config?.category` inside a category-only region gets `undefined` for a failing reactive child and no fallback from that branch. State the rule per source of error, and confirm it with a probe before it ships.

# Evidence

Source, 2026-12-15, `packages/dom/lib`:

- `features/errors.ts`: `findBoundary` returns an ancestor only when its config has `boundary` or `fallback`; `resolveErrorConfig` returns the first config walking up from the origin, category-only included.
- Category-only config reaches the handler: `internal/events.ts` (delegated `on:` catch, `resolveErrorConfig(element)`), `features/direct-events.ts` (`e:` catch, `resolveErrorConfig(element)`), `features/hooks.ts` `runEffectHooks` (`beforeUpdate` / `afterUpdate`, `resolveErrorConfig(el)`), `Suspense.ts` `suspendChild` rejection catch (`resolveErrorConfig(parent)`, then the returned fallback is inserted).
- Boundary config or none: `internal/render.ts` `runReactiveChild` catch and `internal/hydrate.ts` region catch (`getBoundaryConfig(currentBoundary ?? findBoundary(...))`), `runtime.ts` `prop` effect catch and `hook` `beforeMount` catch (`getBoundaryConfig(boundary ?? undefined)`), `runtime.ts` component render catch (`{ phase: "render" }`, no config).

Probe, 2026-12-15 (scratch test under `packages/dom/tests/`, run through the bundle + vitest mid-flight command, deleted after): one handler logging `${phase}:${config?.category}` under `<div error:category="critical">`:

```
reactive child throwing            -> mount:undefined
component render throwing          -> render:undefined
reactive attribute throwing        -> update:undefined
on:click handler throwing          -> event:critical
hook:beforeUpdate throwing on div  -> update:critical
Suspense child Promise.reject      -> mount:critical, fallback rendered inside the div
```
