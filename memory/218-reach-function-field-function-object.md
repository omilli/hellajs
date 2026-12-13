---
title: Reach a function field of a function-or-object union through isPlainObject, never through isFunction's false branch
description: "On a `Handler | RouteWithHooks`-shaped union, `isFunction(x) || isFunction(x.handler)` fails TS2339 - core's `isFunction` predicate is `(...args: unknown[]) => unknown`, which a specific function type is NOT assignable to (parameter contravariance), so its false branch keeps the function member; write `isFunction(x) || (isPlainObject(x) && isFunction(x.handler))`. `isPlainObject` narrows to `Record<string, unknown>`, so a field read typed other than `unknown` (`x.meta` as `Record<string, unknown> | undefined`) still needs the `as RouteWithHooks` cast (TS2322 otherwise), while a field fed straight into another guard (`isFunction(x.handler) ? x.handler : null`) does not."
tags: [typescript, narrowing, isFunction, isPlainObject, type-predicate, union, router, casts, dead-cast, probe]
confirmed: 2026-12-10
---

# Why

Auditing casts as "dead" by eyeball is wrong in both directions on a function-or-object union. Core's
`isFunction(value): value is (...args: unknown[]) => unknown` (`packages/core/lib/internal/utils.ts`)
does not exclude a specific function member such as `Handler = (params: Params, query: Params) => unknown`
in its false branch: `Handler` is not assignable to `(...args: unknown[]) => unknown` (a `Params` parameter
cannot accept `unknown`), so TypeScript keeps it in the union and the follow-up `x.handler` read errors
TS2339. Conversely `isPlainObject(value): value is Record<string, unknown>` exposes every field as
`unknown`, so `return x.meta` against a `Record<string, unknown> | undefined` return type is TS2322 -
that cast is live - while `isFunction(x.handler) ? x.handler : null` compiles cast-free because the
predicate supplies the type. A cast-removal sweep that treats either case uniformly lands a red typecheck.

# Evidence

Probed 2026-12-10 with scratch files under `packages/router/lib/internal/` (deleted after) through
`./node_modules/.bin/vp check --no-fmt <file>`: `isFunction(routeValue) || isFunction(routeValue.handler)`
with `routeValue: RouteValue` → `TS2339: Property 'handler' does not exist on type 'RouteValue'`; the
`isFunction(routeValue) || (isPlainObject(routeValue) && isFunction(routeValue.handler))` form → pass.
Same probe run: `extractHandler` cast-free (`if (isFunction(x)) return x; … isFunction(x.handler) ? x.handler : null`
on `unknown` input) → pass; `extractMeta` cast-free (`if (isPlainObject(x)) return x.meta;`) →
`TS2322: Type 'unknown' is not assignable to type 'Record<string, unknown> | undefined'`. Predicate
signatures read the same date in `packages/core/lib/internal/utils.ts` (`isFunction`, `isPlainObject`).
