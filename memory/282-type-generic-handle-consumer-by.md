---
title: Type a generic-handle consumer by consumed members, never ReturnType<typeof factory>
description: "`ReturnType<typeof fn>` on a generic factory instantiates its type parameter as `unknown`, and under `strictFunctionTypes` a handle holding `(value: T) => void` is not assignable to that `unknown` variant (TS2345) — type the consuming parameter by only the members it calls (e.g. `{ release: () => void }`), or instantiate explicitly (`ReturnType<typeof fn<T>>`)."
tags: [typescript, strictFunctionTypes, contravariance, ReturnType, generics, tsc, probe]
confirmed: 2026-12-17
---

# Why

"Take the factory's return type" is a common way to type a parameter that receives a generic factory's handle, and it silently erases the type parameter: `ReturnType<typeof createOngoing>` resolves `createOngoing<T>`'s `T` to `unknown`. Function-type properties are checked contravariantly under `strictFunctionTypes` (`strict: true` in `tsconfig.base.json`), so a handle whose `resolve` is `(value: T) => void` does not satisfy `{ resolve: (value: unknown) => void }`. The result is TS2345 at every call site that passes a real `T`-typed handle — a contract written with that annotation cannot be implemented verbatim.

# Evidence

`./node_modules/.bin/tsc -p packages/resource/tsconfig.json --noEmit` typechecks one package's `lib/` in place against the base config (no scratch file, no TS5112). On `packages/resource/lib/resource.ts` `settleRun`:

- `request: ReturnType<typeof createOngoing>` → exit 1, TS2345 twice: `Type '(value: T) => void' is not assignable to type '(value: unknown) => void'. ... 'T' could be instantiated with an arbitrary type which could be unrelated to 'unknown'` (2026-12-17).
- `request: { release: () => void }` → exit 0; `settleRun(request.resolve, value, request)` still passes the full handle.

A type annotation in a delta is a type premise (assignability under variance is type-system behavior): run the `-p` probe on the annotation before the contract is written.
