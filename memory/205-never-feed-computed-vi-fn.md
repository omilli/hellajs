---
title: "Never feed computed a vi.fn over a bare signal: the mock forwards previousValue as a write"
description: "`computed(vi.fn(sig))` evaluates as `spy(previousValue)` and the mock runs `implementation.apply(this, args)`, so a bare signal receives `previousValue` as a write (`sig()` reads `undefined` after the first evaluation); `vi.fn(() => sig())` is not a dead closure there - it consumes the argument. A bare computed getter in the same spot receives the argument and ignores it, and a never-read computed hides both because computed is lazy."
tags: [core, tests, vitest, vi-fn, computed, previousValue, signal, spy, mock, bare-getter, sweep]
confirmed: 2026-12-13
---

# Why

A spy written `vi.fn(() => sig())` and handed to `computed(spy)` looks like the plain
`vi.fn(() => bare())` call-tracking shape, but its consumer passes an argument: `computed` calls
its getter with the previous value, and a vitest mock forwards every call argument to its
implementation. Baring the callee therefore calls `sig(previousValue)` - a write, with `undefined`
as the first value. A sibling site whose callee is a computed changes nothing observable today
only because the getter ignores the extra argument. Both shapes keep the wrapper; only a mock that
is itself called with zero args (`effect(runs)`, `untracked(fn)`) is safe to bare. Because
`computed` is lazy, the write happens on first evaluation, so a test that never reads the computed
passes either way and a probe must evaluate the value to see the difference.

# Evidence

Sources verified on 2026-12-13: `packages/core/lib/internal/execution.ts`
`const newValue = computedNode.getter(previousValue);`; `packages/core/lib/computed.ts`
`computed<T>(computedFn: (previousValue?: T) => T): () => T` and its returned zero-parameter
getter `() => { ... return computedNode.value!; }`; `packages/core/lib/signal.ts`
`if (arguments.length > 0)` (entering the setter branch on any argument including `undefined`,
returning before dependency linking); zero-arg call sites in `packages/core/lib/effect.ts`
(`effectNode.fn()`), `packages/core/lib/internal/scheduler.ts` (`effect.fn()`), and
`packages/core/lib/untracked.ts` (`untrackedFn()`); vitest 5.0.4 mock call path in
`node_modules/vitest/dist/chunks/spy.DDMXghXv.js` `returnValue = implementation.apply(this, args);`.

Scratch vitest probes (a temporary `packages/core/tests/zz-scratch-keep-probe.test.ts`, deleted
after) with the computed evaluated:

- signal callee: wrapper `result="a" a()="a"`; bare `vi.fn(a)` `result=undefined a()=undefined
  spyArgs=[[null]]` (`null` is `JSON.stringify(undefined)`, the forwarded `previousValue`).
- computed callee: wrapper `"a!","b!" spyArgs=[[null],["a!"]]`; bare `"a!","b!"
  spyArgs=[[null],["a!"]]` - identical results, argument received and ignored.
- second evaluation forwards the previous result (`"a!"` in the computed-callee probe); on a bare
  signal callee, the first call writes `undefined`, returns `undefined`, and skips tracking.

Empirical confirmation in the real suite: with `const spyB = vi.fn(() => a());` rewritten to
`vi.fn(a)` in `packages/core/tests/topology.test.ts` (test "unsubscribes from inactive signals"),
`./node_modules/.bin/vp test packages/core/tests/topology.test.ts` failed
`AssertionError: expected undefined to be 'a'`; the neighbouring "only subscribes to observed
signals" site passed because its computed is never read.
