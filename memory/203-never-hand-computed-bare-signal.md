---
title: "Never hand computed() a bare signal: its previousValue argument writes the signal"
description: "A bare-getter sweep (`() => s()` -> `s`) must skip `computed(() => s())` (computed passes `previousValue`, so a bare signal is written, not read), `expect(() => x()).toThrow` (the prescribed assertion form), `on:`/`addEventListener` targets with optional params (they receive the event), and compiler test expected-output strings (the arrow is the asserted emit)."
tags: [core, computed, previousValue, signal, sweep, bare-getter, tests, compiler, dom, events]
confirmed: 2026-12-04
---
# Why

`guides/code.md` §Templates makes zero-arg function/signal bindings bare (`{fn}`, never
`{() => fn()}`) and lists three wrapper exceptions: consuming a parameter, preserving a receiver,
composing. Four more arrow shapes look like dead closures under that rule and are load-bearing;
converting any of them is a silent behavior change or a red build:

1. `computed(() => s())` — `computed`'s callback is `(previousValue?: T) => T` and the runtime
   passes the previous value, so `computed(s)` with `s` a `Signal<T>` (getter AND setter overload,
   `packages/core/lib/types.d.ts`) calls `s(previousValue)` and **writes** the signal. The wrapper
   shields the callee from an argument the consumer passes; the guide's exception list does not
   name this case. `effect(() => s())` is safe to bare: it calls its callback with zero args
   (`packages/core/lib/effect.ts` `effectNode.fn()`) and its parameter is `() => unknown`, so no
   inference reads the setter. `untracked(() => s())` is safe only at runtime
   (`packages/core/lib/untracked.ts` `return untrackedFn()`): `untracked<T>(untrackedFn: () => T): T`
   infers `T` from the setter overload, so `untracked(s)` is TS2322 at a typed return and
   TS2363/TS2365 at an arithmetic use. Keep that wrapper or pass `untracked<T>(s)`.
2. `expect(() => x()).toThrow(…)` — `guides/tests.md` §Assertion Patterns prescribes exactly this
   form for "Error thrown"; baring it to `expect(x).toThrow()` is equivalent at runtime but drifts
   from the enforced guide.
3. `on:click={() => toast.dismiss()}` and `addEventListener("focus", () => session.fetch())` —
   the consumer passes the event; `toast.dismiss = (id?: number)` (`packages/headless/lib/toast.ts`)
   would take the MouseEvent as `id`. Convert only when the target's declared parameter list is
   empty. A bare `Signal` as an `on:` handler is worse: the event becomes a write.
4. `plugins/compiler/tests/{transform,imperative}.test.ts` expected-output strings
   (`({ props: { class: () => dyn() } })`, `_hellaChild(_hellaRoot, () => label())`) assert the
   compiler's emit — `maybeReactive` wraps call-containing expressions in exactly that arrow.

Also load-bearing: a wrapper that renames or hides a setter on a public return surface
(`error: () => error()` in `resource()`, `hydrated: () => hydratedSignal()` in `persistStore()`)
is not dead — baring it exposes the signal's setter to consumers at runtime while the declared
type stays `() => T`.

# Evidence

Read 2026-12-04: `packages/core/lib/computed.ts` `export function computed<T>(computedFn:
(previousValue?: T) => T): () => T`; `packages/core/lib/types.d.ts` `export type Signal<T> = {
(): T; (value: T): void }`; `guides/tests.md` §Assertion Patterns table row `| Error thrown |
expect(() => fn()).toThrow("message") |`; `packages/headless/lib/toast.ts` `toast.dismiss =
(id?: number): void =>`; `plugins/compiler/tests/transform.test.ts` fixture strings at the
`class: () => dyn()` / `children: [() => fn()]` assertions. A repo-wide probe
(`rg --pcre2 '<zero-arg-call-body pattern>'` over `packages/`, `docs/`, `examples/`, `guides/`,
`.agents/skills/`, excluding `memory/`, `dist/`, `node_modules/`) found 453 candidates, of which
these classes account for the ones that must stay.
