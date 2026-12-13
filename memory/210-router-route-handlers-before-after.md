---
title: Router route handlers and before/after hooks receive (params, query), never zero args
description: "The router calls every route-level handler and before/after hook through executeHook/invokeRouteGuard with (params, query) when the match has params, (undefined, query) when the callee declares two or more parameters, and (query) otherwise - never with zero args - so a bare callee (routes: { \"/\": renderHome }, handler: renderAdmin, before: checkAuth) forwards the query object to it; that is equivalent to the arrow form only when the callee declares no parameters. Global hooks.before/after are called with (to, from) path strings instead."
tags: [router, hooks, handler, executeHook, invokeRouteGuard, executeGlobalHook, query, params, arity, bare-getter, sweep]
confirmed: 2026-12-13
---

# Why

`routes: { "/": () => renderHome() }` and `handler: () => renderAdmin()` look like dead zero-arg
closures, but the router is an arg-carrying consumer: the arrow discards the router's arguments, a
bare callee receives them. Rewriting the arrow is observational-equivalent only when the callee
declares no parameters (a `vi.fn(() => {})` spy asserted on call count, a `const checkAuth = () =>
true` guard); a callee with an optional or required parameter would read the query object as that
parameter. The arity branch matters too: on a parameterless route a callee declaring two or more
parameters is called as `fn(undefined, query)`, so `fn.length` selects the call shape. Global
`hooks.before`/`hooks.after` are a different consumer again - `(to, from)` path strings, query
included in `to`.

# Evidence

Read 2026-12-06: `packages/router/lib/internal/hooks.ts` `executeHook(handler, params, query,
errorPrefix)` - `if (Object.keys(params).length > 0) hookResult = fn(params, query); else if
(handler.length >= 2) hookResult = fn(undefined, query); else hookResult = fn(query);` inside a
try/catch that logs `[router] <errorPrefix>:`; `executeGlobalHook(hookFn, to, from, errorPrefix)`
calls `hookFn(to, from)` - reached only by the global `after` hook
(`executeRouteWithHooks`: `executeGlobalHook(after, toPath, fromPath, "Global after")`); the global
`before` and `leave` hooks are invoked directly in `matched.ts` - `runGlobalBefore` calls
`globalBefore(toPath, route().path)`, `runLeaveGuards` calls `globalLeave(toPath, fromRoute.path)` -
so every global hook receives `(to, from)` path strings; `packages/router/lib/internal/matched.ts`
`invokeRouteGuard(guard, params, query, errorPrefix)` applies the same three-way branch to
route-level `before`/`leave` guards and interprets the result as a verdict;
`packages/router/lib/types.d.ts` `export type Handler = (params: Params, query: Params) => unknown;`
and `RouteValue = Handler | RouteWithHooks`. Rewrites that passed `vp run coverage router`
(28 files / 270 tests) on the same date: `packages/router/tests/reset-router.test.ts`
`routes: { "/": handler }` with `handler = vi.fn(() => {})` asserted through `toHaveBeenCalledTimes`;
`packages/router/docs/index.mdx` and `packages/router/docs/api/router.mdx` `before: checkAuth` with
`const checkAuth = () => true` declared above each use.
