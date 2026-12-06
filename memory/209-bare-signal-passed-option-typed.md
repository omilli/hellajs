---
title: "A bare signal passed to an option typed (() => K) | K infers K as void for untyped consumer params"
description: "Converting `key: () => userId()` to `key: userId` against `key?: (() => K) | K` makes TypeScript infer `K` as `void` wherever nothing else pins it, so an untyped fetcher param (`resource((id) => fetch(...), { key: userId })`) types `id` as `void` with no error; a typed fetcher param (`(id: number)`) pins `K` first and stays clean, and the loud form of the same rule is `untracked(s)` TS2322 / TS2345. Pass the type argument (`untracked<T>(s)`) or type the consuming parameter; the systemic fix is `Signal<T>`'s overload order in core."
tags: [resource, core, types, signal, inference, void, key, untracked, bare-getter, sweep, tsc, docs]
confirmed: 2026-12-06
---

# Why

`Signal<T>` is `{ (): T; (value: T): void }` (`packages/core/lib/types.d.ts`) — the setter is the
last call signature. When a bare signal reaches a generic `() => T` parameter, inference reads that
last signature and `T` becomes `void`: loud at a typed use (`untracked(s)` is TS2322 at a typed
return, TS2345 as a typed argument; `vi.fn(s)` types the mock as the setter), silent where the
value flows into a template literal or an object property. The same rule reaches option unions:
`key?: (() => K) | K` (`packages/resource/lib/types/resource.d.ts`) accepts a `Signal<K>`
structurally, so a bare-getter rewrite of `key: () => userId()` to `key: userId` compiles and runs
identically (`resolveKey` in `packages/resource/lib/resource.ts` casts `key as () => K` and calls
it with zero args) while every consumer parameter contextually typed from `K` — an untyped fetcher
param — becomes `void`. A typed fetcher param (`(id: number) => ...`) contributes `K = number`
before the key is processed and wins. No gate sees the silent form: `vp run coverage`, `vp run
lint`, `vp run skills-check`'s example typecheck, and `vp run doc-snippets`' strict tier all exit 0.
A sweep that converts docs fences with untyped fetcher params therefore ships examples whose fetcher
param hovers as `void`; either type those params in the same edit or fix the root — `Signal<T>`'s
overload order (getter last) in core, or a getter-only option type.

# Evidence

tsc probes (2026-12-06, a scratch `packages/resource/tests/zz-scratch-key-infer.ts`, deleted after;
`tsc --ignoreConfig --noEmit --strict --moduleResolution bundler` with the root `tsconfig.base.json`
flags):

- `const userId = signal(1); resource((id) => { const p: never = id; return Promise.resolve({ id }); }, { key: userId })`
  → `TS2322: Type 'void' is not assignable to type 'never'` (the reveal of `id`'s type).
- `resource((id: number) => Promise.resolve({ id }), { key: userId })` → no error; with
  `const nid = signal<string | null>(null)`, `resource((id: string | null) => ..., { key: nid, refetchOnKeyChange: true })`
  → no error.
- A fetcher that returns a non-Promise (plain object) fails the `Fetcher<T, K> = (key: K) => Promise<T>`
  overload first (TS2769) and contaminates the reading — probe with a Promise-returning fetcher.

`node ./scripts/bundle.ts resource --quiet` the same day: `untracked(rawData)` inside
`structuralShare<T>(...)` → `resource.ts(350,61): error TS2345: Argument of type 'void' is not
assignable to parameter of type 'T | undefined'`; `untracked<T | undefined>(rawData)` → exit 0.

Sources read: `packages/resource/lib/types/resource.d.ts` `key?: (() => K) | K`;
`packages/resource/lib/resource.ts` `resolveKey`, `isEnabled`; `packages/core/lib/types.d.ts`
`Signal<T>`; `packages/core/lib/untracked.ts` `untracked<T>(untrackedFn: () => T): T`;
`packages/core/lib/effect.ts` `effect(effectFn: () => unknown, ...)` (no generic — `effect(s)` is
safe); `packages/core/lib/computed.ts` `computed<T>(computedFn: (previousValue?: T) => T)`.
