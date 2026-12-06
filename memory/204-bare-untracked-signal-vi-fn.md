---
title: "Bare untracked(signal) and vi.fn(signal) fail the type layer: Signal<T> inference resolves the setter overload"
description: "Passing a signal bare to a generic `() => T` parameter or to `vi.fn` does not type-check: `untracked(sig)` infers `void` or `unknown` instead of the getter's type (TS2322 at a typed return, TS2363/TS2365/TS18046 at an arithmetic use) and `vi.fn(sig)` is a mock callable as `(value: T) => void` (TS2345 at `effect(mock)`) - keep `() => sig()` or pass the type argument explicitly (`untracked<T>(s)`, `vi.fn<() => T>(sig)`); `effect(sig)` is safe because its parameter is `() => unknown`. A clean tsc on the bare form proves nothing: a use behind an `=== undefined` guard narrows the `void` away, so reveal the inferred type before accepting the conversion."
tags: [core, types, signal, overload, inference, untracked, vi-fn, Mock, bare-getter, sweep, tsc, doc-snippets]
confirmed: 2026-12-06
---

# Why

`Signal<T>` is `{ (): T; (value: T): void }` (`packages/core/lib/types.d.ts`). A wrapper
`untracked(() => sig())` looks like a dead closure at runtime (`untracked` calls its argument with
zero args), but it narrows the callee to the getter for inference. Remove it and TypeScript reads
both call signatures: for a generic `Signal<T>` the result is `void`, for a concrete signal it is
`unknown` or `void` depending on context. The damage is silent where the result is discarded
(`untracked(sig);` compiles) and surfaces one line later where the value is used, so a sweep that
counts candidates by the arrow's shape alone lands a red bundle (the `.d.ts` tsc pass) and
type-invalid doc fences. The surfacing is not guaranteed: when the only use sits behind an
`=== undefined` guard (`if (v === undefined || !map.has(v))`), the right operand narrows the `void`
result and the call compiles, so `tsc` exits 0 on a value typed `void`. A clean typecheck after
barring a signal through `untracked` is therefore not evidence; reveal the type (`const __r: T = v`)
or pass the type argument up front. `vi.fn(sig)` fails the same way for a different reason: `Mock<T>` declares
`(...args: Parameters<T>): ReturnType<T>`, and `Parameters` of an overloaded type resolves the last
overload, so the mock is typed as the setter. `effect(sig)` carries no generic to infer, so it is
the one read-style consumer that accepts a bare signal.

# Evidence

tsc 7.0.2 probes on 2026-12-06 (scratch files under `packages/core/tests`, deleted after, flags
from the root `tsconfig.json`):

- `export function peek<T>(s: { (): T; (value: T): void }): T { return untracked(s); }` gives
  `TS2322: Type 'void' is not assignable to type 'T'`. The same error is raised by
  `node ./scripts/bundle.ts core` for `peekSignal` in
  `packages/core/lib/internal/collections.ts` when its body is `return untracked(s);`.
- `const multiplier = signal(10); const factor = untracked(multiplier); base * factor` gives
  `TS18046: 'factor' is of type 'unknown'`. `node ./scripts/doc-snippets.ts` reports the same
  shape as `TS2363` (`The right-hand side of an arithmetic operation must be of type ...`) and,
  for `untracked(total) + count()`, `TS2365: Operator '+' cannot be applied to types 'void' and
  'number'`.
- `effect(vi.fn(signal(0)))` gives `TS2345: Argument of type 'Mock<Signal<number>>' is not
  assignable to parameter of type '() => unknown'. Target signature provides too few arguments.
  Expected 1 or more, but got 0.`
- These compile: `untracked<T>(s)`, `vi.fn<() => number>(sig)`, `const g: () => number = sig`,
  `effect(vi.fn(computed(() => sig())))`, `effect(sig)`.
- A JSX-child consumer is the one slot that accepts the setter-typed mock: `packages/dom/tests/fragment-roots.test.tsx`
  `const tracker = vi.fn(count);` passed `vp check` as the child `<span id="fx">{tracker}</span>`
  (`HellaPrimitive`'s `(...args: unknown[]) => unknown` arm), while the same bare form in
  `packages/dom/tests/runtime.test.tsx` gave 4x `TS2345` at `effect(bodyTracker)` and
  `registry.addEffect(root, innerTracker)` (`addEffect(node: Node, effectFn: () => void)`,
  `packages/dom/lib/registry.ts`); `vi.fn<() => number>(count)` cleared all four (2026-12-06).
- Guard-masked form: `tsc --ignoreConfig --noEmit --strict --target es2022 --moduleResolution bundler
  --skipLibCheck` on a scratch file with `const focusedKey = signal<string | undefined>(undefined);
  const a = untracked(focusedKey);` gave `TS2345: Argument of type 'void' is not assignable to
  parameter of type 'string'` at an unguarded `map.has(a)` and at `map.has(b)` for `const b: void = a`,
  but NO error for `if (a === undefined || !map.has(a)) {}` nor for the same guard over `b`. In
  `packages/headless/lib/calendar.tsx` the month-rebuild effect's `const focused = untracked(focusedKey)`
  followed by exactly that guard passed `tsc --noEmit -p packages/headless/tsconfig.json` with exit 0
  while a `const __reveal: never = focused` probe reported `TS2322: Type 'void' is not assignable to
  type 'never'`; `untracked<string | undefined>(focusedKey)` typed `focused` as `string | undefined`
  (the same reveal compiled) and is the form the guide prescribes (2026-12-06).

Sources read the same day: `packages/core/lib/untracked.ts`
`export function untracked<T>(untrackedFn: () => T): T`; `packages/core/lib/effect.ts`
`export function effect(effectFn: () => unknown, options?: EffectOptions)`;
`node_modules/@vitest/spy/dist/index.d.ts` (vitest 5.0.4) `type MockParameters<T ...> =
T extends Constructable ? ConstructorParameters<T> : T extends Procedure ? Parameters<T> : never`
and `type Mock<T ...> = MockInstance<T> & (... (...args: MockParameters<T>): MockReturnType<T>)`;
`node_modules/vitest/dist/chunks/config.d.QBNYCgFU.d.ts`
`declare function fn<T extends Procedure | Constructable = Procedure>(originalImplementation?: T): Mock<T>`.
