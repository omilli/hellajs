---
title: "Declare a dynamic-key read unknown before a shape predicate: a deferred indexed access intersected with the shape resolves its members through the constraint"
description: "`const current = this[key as keyof T]` narrowed by `isStore(current)` (`value is StoreShape`) becomes `Store<T, never>[keyof T] & StoreShape`, whose `$update` resolves through the constraint into a union of three overload-sets (TS2349, not callable); `const current: unknown = ...` lets the predicate narrow to exactly `StoreShape`. The same predicate's aliased const (`const initialIsStore = isStore(initial)`) narrows `initial` to `T & StoreShape` inside a later ternary, where a following `as Record<symbol, X>` cast needs `as unknown as` (TS2352 otherwise)."
tags: [typescript, narrowing, type-predicate, indexed-access, intersection, aliased-conditions, store, isStore, StoreShape, create.ts, TS2349, TS2352]
confirmed: 2026-12-21
---

# Why

A `value is Shape` predicate applied to a binding whose declared type is a deferred indexed access
(`Store<T, never>[keyof T]`, the type of `this[key as keyof T]` under a generic `T`) does not
narrow to `Shape`: the declared type is neither a union to filter nor a supertype of `Shape`, so
TypeScript intersects them, and member lookup on the intersection resolves the indexed access
through its constraint (`keyof T` widening to `string | number | symbol`) into a union of three
key-kind members. A call through a member that is itself an overloaded type (`Store`'s `$update`)
then fails with TS2349 ("Each member of the union type ... has signatures, but none of those
signatures are compatible with each other"), while a zero-arg member (`$snapshot`) happens to
compile. Declaring the binding `unknown` first is the accurate type for an arbitrary dynamic-key
read and makes the predicate narrow to exactly `Shape`, cast-free.

Separately, a `const` alias of a type-predicate call (`const isStoreX = isStore(x)`) narrows `x`
wherever the alias is used as a condition (TS 4.4+ aliased conditions), including inside a ternary
that follows. A cast written against the un-narrowed `x` (`x as Record<symbol, X>`, allowed for a
bare type parameter) then sees `T & Shape` and fails TS2352 because the `Shape` constituent has no
symbol index signature; widening the cast target to `Record<PropertyKey, ...>` does not help (the
`Shape` constituent still rejects it). Route the read through `as unknown as`, the idiom the
package already uses for private-symbol slot reads.

# Evidence

2026-12-21, `packages/store/lib/internal/create.ts` with `isStore(value: unknown): value is
StoreShape` in `packages/store/lib/internal/utils.ts`:

- `const current = this[key as keyof T]; ... if (isPlainObject(value) && isStore(current)) {
  current.$update(value); }` — `./node_modules/.bin/vp run coverage store` exited 1 at the bundle
  step: `create.ts(233,19): error TS2349: This expression is not callable. Each member of the union
  type '{ <P extends Record<string, unknown>>(partial: PartialDeep<T[string]> & P): ...; (mutator:
  (draft: Snapshot<...>) => void): ...; } | { ...; } | { ...; }' has signatures, but none of those
  signatures are compatible with each other.` Changing the binding to
  `const current: unknown = this[key as keyof T];` removed it; the downstream
  `if (!isFunction(current)) throw ...; current(value);` still compiles through core's
  `isFunction(value: unknown): value is (...args: unknown[]) => unknown`.
- `const initialIsStore = isStore(initial); const sourceSettable = initialIsStore ? (initial as
  Record<symbol, Set<string> | undefined>)[settableRegistry] : undefined;` — same bundle step:
  `create.ts(93,8): error TS2352: Conversion of type 'T & StoreShape' to type 'Record<symbol, Set
  | undefined>' may be a mistake ... Index signature for type 'symbol' is missing in type
  'Record<string, unknown> & StoreShape'.` With `isStore` returning bare `boolean` the cast
  compiled (no narrowing reached `initial`); `(initial as unknown as Record<symbol, Set<string> |
  undefined>)[settableRegistry]` restored it, matching `packages/store/lib/internal/deep.ts`
  `isMarked`'s `(fn as unknown as Record<symbol, unknown>)[collectionMarker]`.
- After both: `./node_modules/.bin/vp run coverage store` exit 0 (17 files, 213 tests, Lines 100 %)
  and `./node_modules/.bin/vp run lint` exit 0.
- A scratch probe of the five guarded call sites with concrete types (`value.$snapshot()`,
  `prev.$update(next)`, `member.$cleanup()`, `current.$update(partial)`, `leaf.$cleanup()`) had
  compiled with zero diagnostics and proved nothing about either site: both failures live in the
  generic binding and the aliased const, not in the guarded shapes.
