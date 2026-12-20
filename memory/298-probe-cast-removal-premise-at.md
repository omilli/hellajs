---
title: "Probe a cast-removal premise at the real call site under the generic, never with a concrete type argument: ExtractParams<T> unions an optional-token arm Params rejects"
description: "`params as Params` in router's `href`/`navigate` is a LIVE cast: under the unresolved generic `T extends string`, `ExtractParams<T>` expands to a union whose `:param?` arm is `{ [x: string]: string | undefined }` (`types.d.ts` `SegmentParams` maps `:param?` to `{ [K in Param]?: string }`), which TS2345-rejects at `buildPath(path, params, query)` against `params: Params = Record<string, string>`; a scratch probe with a concrete pattern (`ExtractParams<\"/users/:id\">` = `{ id: string }`) compiles cast-free and proves nothing about the generic call site."
tags: [typescript, casts, dead-cast, generic, conditional-type, ExtractParams, SegmentParams, router, href, navigate, buildPath, probe, TS2345, plan-premise]
confirmed: 2026-12-21
---

# Why

A cast-removal sweep that probes "is this cast dead?" with a concrete type argument gets a false
green: the conditional type `ExtractParams<T>` only exposes its optional-token arm when `T` is
left unresolved, and that arm is exactly the one the target parameter type rejects. Landing the
"dead" cast removal then fails the type gate at the real call site, after the plan has already
ticked the premise as probed. The direction of the fix is a parameter-type widening in the callee
(`internal/path.ts buildPath`), not a cast removal at the callers — a different file from the one
the sweep names, so the item routes back to the plan as a wrong premise.

# Evidence

2026-12-21, `packages/router/lib/types.d.ts`: `export type ExtractParams<T extends string> =
PatternSegments<T>`; `SegmentParams<S>` maps `:${infer Param}?` to `{ [K in Param]?: string }`.
`packages/router/lib/internal/path.ts`: `export function buildPath(path: string, params: Params,
query: Params)`; `Params = Record<string, string>`. With the cast removed in both
`packages/router/lib/href.ts` and `packages/router/lib/navigate.ts`,
`./node_modules/.bin/vp check packages/router` exited 1 with two `typescript(TS2345)` findings:
"Argument of type 'Params | { [x: string]: string | undefined; } | { [x: string]: string; } |
{ \"*\": string; } | {}' is not assignable to parameter of type 'Params'". Restoring the two
`params as Params` casts returned the same command to exit 0 (47 formatted, 45 lint/type-clean).
The other cast removals in the same pass (`extractHandler` on `unknown` input through
`isFunction`/`isPlainObject` narrowing) compiled clean, so the failure is specific to the generic
conditional type, not to cast removal in general.
