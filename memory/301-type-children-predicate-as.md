---
title: "Type a children predicate as RouteWithHooks & { children: Routes } to narrow RouteValue to a required cast-free children"
description: "On `RouteValue = Handler | RouteWithHooks` (an interface whose `children` is optional), a guard typed `x is RouteWithHooks & { children: Routes }` makes the use site read `x.children` as the required `Routes` with no cast, and its body compiles cast-free as `isPlainObject(x) && !!x.children`; a plain `x is RouteWithHooks` predicate leaves `children` optional and forces every reader to re-cast it."
tags: [typescript, narrowing, type-predicate, intersection, router, RouteValue, RouteWithHooks, Routes, hasChildren, casts, dead-cast, probe]
confirmed: 2026-12-21
---

# Why

`RouteWithHooks` is an interface with `children?: Routes`, so a guard that narrows `RouteValue`
(`Handler | RouteWithHooks`) to `RouteWithHooks` leaves `x.children` typed `Routes | undefined`
and every reader re-casts (`x.children as Record<string, RouteValue | string>`) to pass it where
a `Routes` is required. Declaring the predicate as the intersection `RouteWithHooks &
{ children: Routes }` instead carries the requiredness into the narrowed type: the use site
assigns `x.children` to a `Routes` with no cast, so a re-typing pass can delete the casts
outright. The predicate body needs no cast either: after `isPlainObject(x)` the `children`
read compiles as `!!x.children` (the guard's `Record<string, unknown>` narrowing exposes the
property), so the old `(x as RouteWithHooks).children` form goes too. One consequence to carry
forward: inside a branch guarded this way, `isFunction(x)` can never be true (the guard already
proved a plain object), so a handler fallback should test only the object's `handler` field.

# Evidence

2026-12-21, `packages/router/lib/types.d.ts` (`RouteWithHooks.children?: Routes`,
`RouteValue = Handler | RouteWithHooks`), `packages/router/lib/internal/utils.ts` `hasChildren`
(`routeValue: RouteValue` returning `routeValue is RouteWithHooks & { children: Routes }`, body
`isPlainObject(routeValue) && !!routeValue.children`), `packages/router/lib/internal/match.ts`
`matchNestedEntry` (`matchNestedRoute(routeValue.children, ...)` against a `routeMap: Routes`
parameter). Probe: a scratch file under `packages/router/lib/internal/` run through
`./node_modules/.bin/vp check --no-fmt <file>` (deleted after) compiled
`if (hasChildren(routeValue) && remaining) { const childMap: Routes = routeValue.children; ... }`
with no diagnostic. After the re-typing landed, `./node_modules/.bin/vp check packages/router`
exited 0 (47 formatted, 45 lint/type-clean) and `rg -n 'as RouteWithHooks|as RouteValue'
packages/router/lib/internal/match.ts` returned 0 lines.
