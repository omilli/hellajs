---
title: "Never hand computed() a bare signal: its previousValue argument writes the signal"
description: "A bare-getter sweep (`() => s()` -> `s`) must skip `computed(() => s())` (computed passes `previousValue`, so a bare signal is written, not read), `expect(() => x()).toThrow` (the prescribed assertion form), `on:`/`addEventListener` targets with optional params (they receive the event), and compiler test expected-output strings (the arrow is the asserted emit)."
tags: [core, computed, previousValue, signal, sweep, bare-getter, tests, compiler, dom, events]
confirmed: 2026-12-13
---
# Why

`guides/code.md` §Templates makes zero-arg function/signal bindings bare (`{fn}`, never
`{() => fn()}`) and lists three wrapper exceptions: consuming a parameter, preserving a receiver,
composing. Four more arrow shapes look like dead closures under that rule and are load-bearing;
converting any of them is a silent behavior change or a red build:

1. `computed(() => s())` — `computed`'s callback is `(previousValue?: T) => T`
   (`packages/core/lib/computed.ts`) and the runtime calls it with the previous value
   (`packages/core/lib/internal/execution.ts` `computedNode.getter(previousValue)`), so
   `computed(s)` with `s` a `Signal<T>` (getter AND setter overload, `packages/core/lib/types.d.ts`)
   calls `s(previousValue)` and **writes** the signal — and it compiles clean, so nothing flags it.
   The wrapper shields the callee from an argument the consumer passes. §Templates' three-item
   exception list does not name this case; the guide's verification checklist does
   (`computed(() => s())` stays wrapped (previousValue)). `effect(() => s())` is safe to bare: it
   calls its callback with zero args (`packages/core/lib/effect.ts` `effectNode.fn()`) and its
   parameter is `() => unknown`, so no inference reads the setter. `untracked(() => s())` is safe
   only at runtime (`packages/core/lib/untracked.ts` `return untrackedFn()`):
   `untracked<T>(untrackedFn: () => T): T` infers `T` from the setter overload, so `untracked(s)`
   is TS2322 at a typed return and TS2362/TS2363/TS2365 at an arithmetic use (TypeScript 7.0.2).
   Keep that wrapper or pass `untracked<T>(s)` — the checklist's prescribed form for a bare signal
   through a generic `() => T` parameter.
2. `expect(() => x()).toThrow(…)` — `guides/tests.md` §Assertion Patterns prescribes exactly this
   form for "Error thrown"; baring it to `expect(x).toThrow()` is equivalent at runtime but drifts
   from the enforced guide.
3. `on:click={() => toast.dismiss()}` (`docs/src/demos/sonner-demo.tsx`) — the consumer passes the
   event (`packages/dom/lib/internal/events.ts` `handler.call(element, event)`), and
   `toast.dismiss = (id?: number): void =>` (`packages/headless/lib/toast.tsx`) would take the
   MouseEvent as `id`. Same for any `addEventListener` target whose declared parameter is not
   empty: convert only when the target's parameter list is empty. A bare `Signal` as an `on:`
   handler is worse: the event becomes a write.
4. `plugins/compiler/tests/{transform,imperative}.test.ts` expected-output strings
   (`({ props: { class: () => dyn() } })`, `_hellaChild(_hellaRoot, () => label())`) assert the
   compiler's emit — `maybeReactive` (`plugins/compiler/src/utils/reactive.mjs`) wraps
   call-containing expressions in exactly that arrow.

Not a wrapper exception: a signal exposed bare on a public return surface under a `() => T`
declared type. `resource()` returns its `error` signal bare (`packages/resource/lib/resource.ts`,
declared `error: () => ResourceError | undefined` in
`packages/resource/lib/types/resource.d.ts`) and `persistStore()` returns `hydrated: hydratedSignal`
(`packages/store/lib/persistStore.ts`, declared `readonly hydrated: () => boolean` in
`packages/store/lib/types.d.ts`). The setter is reachable at runtime there and the source accepts
that; do not cite either as a reason to keep a `() => x()` wrapper on a return object.

# Evidence

Read 2026-12-04, re-verified 2026-12-13: `packages/core/lib/computed.ts` `export function
computed<T>(computedFn: (previousValue?: T) => T): () => T`; `packages/core/lib/internal/execution.ts`
`computedNode.getter(previousValue)`; `packages/core/lib/types.d.ts` `export type Signal<T> = {
(): T; (value: T): void }`; `packages/core/lib/effect.ts` `export function effect(effectFn: ()
=> unknown, …)` and `effectNode.fn()`; `packages/core/lib/untracked.ts` `export function
untracked<T>(untrackedFn: () => T): T`; `guides/code.md` §Templates exception list and its
verification checklist (`computed(() => s())` stays wrapped (previousValue); `untracked<T>(s)`);
`guides/tests.md` §Assertion Patterns table row `` | Error thrown | `expect(() =>
fn()).toThrow("message")` | ``; `packages/headless/lib/toast.tsx` `toast.dismiss = (id?:
number): void =>`; `packages/dom/lib/internal/events.ts` `handler.call(element, event)`;
`plugins/compiler/tests/transform.test.ts` fixture strings `class: () => dyn()` / `children: [() =>
fn()]`; `plugins/compiler/tests/imperative.test.ts` `_hellaChild(_hellaRoot, () => label())`;
`plugins/compiler/src/utils/reactive.mjs` `maybeReactive` — `containsCall(expr) ?
arrowFunctionExpression([], expr) : expr`. TS diagnostics reproduced with the repo's `tsc` 7.0.2
(`--noEmit --strict --ignoreConfig`) on `untracked(s)` with `s: Signal<number>`: TS2322 at
`const r: number = untracked(s)`; TS2362 at `-`/`*` with the void operand left, TS2363 with it
right; TS2365 at `+`; `computed(s)` compiles with no diagnostic. A repo-wide probe on 2026-12-04
(`rg --pcre2 '<zero-arg-call-body pattern>'` over `packages/`, `docs/`, `examples/`, `guides/`,
`.agents/skills/`, excluding `memory/`, `dist/`, `node_modules/`) found 453 candidates, of which
these classes account for the ones that must stay.
