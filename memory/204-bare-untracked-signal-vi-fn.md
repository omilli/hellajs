---
title: "Bare untracked(signal) and vi.fn(signal) fail the type layer: Signal<T> inference resolves the setter overload"
description: "Passing a signal bare to a generic `() => T` parameter or to `vi.fn` fails the type layer: `untracked(sig)` infers `void` instead of the getter's type (TS2322 at a typed return, TS2362/TS2363 on a `*` operand, TS2365 on a `+` operand; silent where the value is discarded) and `vi.fn(sig)` is a mock callable as `(value: T) => void` (TS2345 at `effect(mock)` and `registry.addEffect(node, mock)`) - keep `() => sig()` or pass the type argument explicitly (`untracked<T>(s)`, `vi.fn<() => T>(sig)`); `effect(sig)` is safe because its parameter is `() => unknown`. A clean tsc on the bare form proves nothing: a use behind an `=== undefined` guard narrows the `void` away, so reveal the inferred type before accepting the conversion."
tags: [core, types, signal, overload, inference, untracked, vi-fn, Mock, bare-getter, sweep, tsc, doc-snippets]
confirmed: 2026-12-13
---

# Why

`Signal<T>` is `{ (): T; (value: T): void }` (`packages/core/lib/types.d.ts`). A wrapper
`untracked(() => sig())` looks like a dead closure at runtime (`untracked` calls its argument with
zero args), but it narrows the callee to the getter for inference. Remove it and TypeScript reads
both call signatures: the last one (the setter) wins, so the result is `void` - for a generic
`Signal<T>` and for a concrete signal alike. The damage is silent where the result is discarded or
tolerated (`untracked(sig);`, `-factor` and a template-literal use compile) and surfaces one line
later where the value is used, so a sweep that counts candidates by the arrow's shape alone lands a
red bundle (the `.d.ts` tsc pass) and type-invalid doc fences. The surfacing is not guaranteed:
when the only use sits behind an `=== undefined` guard (`if (v === undefined || !map.has(v))`), the
right operand narrows the `void` result and the call compiles, so `tsc` exits 0 on a value typed
`void`. A clean typecheck after barring a signal through `untracked` is therefore not evidence;
reveal the type (`const __r: never = v`) or pass the type argument up front. `vi.fn(sig)` fails the
same way for a different reason: `Mock<T>` declares the call signature
`(...args: MockParameters<T>): MockReturnType<T>` (`Parameters<T>` / `ReturnType<T>` for a callable
`T`), and `Parameters` of an overloaded type resolves the last overload, so the mock is typed as
the setter. `effect(sig)` carries no generic to infer (`() => unknown` parameter), so it accepts a
bare signal; so does any zero-parameter function slot with a concrete return type, such as
`registry.addEffect`'s `() => void`.

# Evidence

tsc 7.0.2 with vitest 5.0.4, scratch files under `packages/{core,dom,headless}/tests`, deleted
after. First observed 2026-12-06; every tsc probe re-run 2026-12-13 with the flags from the root
`tsconfig.json` unless noted.

- `export function peek<T>(s: { (): T; (value: T): void }): T { return untracked(s); }` gives
  `TS2322: Type 'void' is not assignable to type 'T'`; an imported `Signal<T>` parameter gives the
  same. `node ./scripts/bundle.ts core` raised the same error for `peekSignal` in
  `packages/core/lib/internal/collections.ts` when its body was `return untracked(s);` (observed
  2026-12-06, not re-run: the bundle rewrites `dist/`; the declaration step is
  `tsc --project <pkg tsconfig> --emitDeclarationOnly`, `scripts/bundle/declarations.ts`). The
  committed body is `return untracked<T>(s);`.
- `const multiplier = signal(10); const factor = untracked(multiplier); base * factor` gives
  `TS2363: The right-hand side of an arithmetic operation must be of type 'any', 'number', 'bigint'
  or an enum type.` - inline `base * untracked(multiplier)` the same, `factor * base` is TS2362,
  and `untracked(total) + count()` is `TS2365: Operator '+' cannot be applied to types 'void' and
  'number'`. `const r: never = factor` reveals `TS2322: Type 'void' is not assignable to type
  'never'`: the inferred type is `void`, also for generic, union-typed, intersection-typed and
  indexed signals, in `.ts` and `.tsx`, under `tsconfig.base.json`-style flags with `@hellajs/core`
  mapped to `packages/core/lib` (the shape `node ./scripts/doc-snippets.ts` checks,
  `scripts/snippets/tsc.ts`), and without `--strict`. A `TS18046` / `unknown` result did not
  reproduce in any of those probes. `-factor` and `${factor}` compile with no diagnostic.
- `effect(vi.fn(signal(0)))` gives `TS2345: Argument of type 'Mock<Signal<number>>' is not
  assignable to parameter of type '() => unknown'. Target signature provides too few arguments.
  Expected 1 or more, but got 0.`; `mock.mock.calls` is typed `[value: number][]`.
- These compile: `untracked<T>(s)`, `vi.fn<() => number>(sig)`, `const g: () => number = sig`,
  `effect(vi.fn(computed(() => sig())))`, `effect(sig)`, `registry.addEffect(root, sig)`.
- A JSX-child consumer accepts the setter-typed mock: `packages/dom/tests/fragment-roots.test.tsx`
  still holds `const tracker = vi.fn(count);` as the child `<span id="fx">{tracker}</span>`
  (`HellaPrimitive`'s `(...args: unknown[]) => unknown` arm, `packages/dom/lib/types/nodes.d.ts`)
  and type-checks clean (2026-12-13). The bare form at the four consumers in
  `packages/dom/tests/runtime.test.tsx` gave 4x `TS2345` (`effect(bodyTracker)`,
  `effect(outerTracker)`, 2x `registry.addEffect(root, innerTracker)`;
  `addEffect(node: Node, effectFn: () => void)`, `packages/dom/lib/registry.ts`); those four sites
  are now `vi.fn<() => number>(count)` and type-check clean.
- Guard-masked form: `tsc --ignoreConfig --noEmit --strict --target es2022 --moduleResolution bundler
  --skipLibCheck` on a scratch file with `const focusedKey = signal<string | undefined>(undefined);
  const a = untracked(focusedKey);` gives `TS2345: Argument of type 'void' is not assignable to
  parameter of type 'string'` at an unguarded `map.has(a)` and at `map.has(b)` for `const b: void = a`,
  but NO error for `if (a === undefined || !map.has(a)) {}` nor for the same guard over `b`;
  `const __reveal: never = a` reports `TS2322: Type 'void' is not assignable to type 'never'`, and
  `untracked<string | undefined>(focusedKey)` types the result as `string | undefined`. In
  `packages/headless/lib/calendar.tsx` the `rebuild` body's `const focused = untracked(focusedKey)`
  followed by exactly that guard over `cellIndex.has(focused)` passed
  `tsc --noEmit -p packages/headless/tsconfig.json` with exit 0 (observed 2026-12-06; the identical
  shapes reproduce under the scratch probe, the file itself was not reverted). The committed line is
  now `untracked<string | undefined>(focusedKey)`, the form `guides/code.md` prescribes (a bare
  signal through a generic `() => T` parameter carries the explicit type argument); the package
  check still exits 0 (2026-12-13).

Sources read 2026-12-13: `packages/core/lib/types.d.ts` `Signal<T>`; `packages/core/lib/untracked.ts`
`export function untracked<T>(untrackedFn: () => T): T`; `packages/core/lib/effect.ts`
`export function effect(effectFn: () => unknown, options?: EffectOptions)`;
`node_modules/vite-plus/dist/test/index.d.ts` `export * from 'vitest'` (tests import `vi` from
`vite-plus/test`); `node_modules/@vitest/spy/dist/index.d.ts` (vitest 5.0.4)
`type MockParameters<T ...> = T extends Constructable ? ConstructorParameters<T> : T extends Procedure ? Parameters<T> : never`,
`type MockReturnType<T ...> = T extends Constructable ? InstanceType<T> : T extends Procedure ? ReturnType<T> : never`,
and `type Mock<T ...> = MockInstance<T> & (T extends Constructable ? ... : { new (...args: MockParameters<T>): MockReturnType<T>; (...args: MockParameters<T>): MockReturnType<T>; }) & { [P in keyof T]: T[P] }`
(the `...` elides the two Constructable arms);
`node_modules/vitest/dist/chunks/config.d.QBNYCgFU.d.ts`
`declare function fn<T extends Procedure | Constructable = Procedure>(originalImplementation?: T): Mock<T>`.
