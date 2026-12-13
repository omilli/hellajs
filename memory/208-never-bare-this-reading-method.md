---
title: "Never bare a this-reading method out of expect().toThrow: it runs receiverless and passes vacuously"
description: "A dead-looking `expect(() => data.$cleanup()).not.toThrow()` is runtime-equivalent to the bare form only when the callee is a closure. Store reserved methods are `function (this: Store)` properties: `$cleanup` starts with `deepCleanup(this)` and `deepCleanup` returns on a falsy argument, so `expect(data.$cleanup).not.toThrow()` calls it with `this === undefined`, touches nothing, and passes without exercising cleanup. Before removing the wrapper in any `expect(...).toThrow` site, confirm the callee is a signal/computed/arrow closure, not a function property that reads `this`."
tags: [store, tests, vitest, expect, toThrow, this, receiver, bare-getter, cleanup, vacuous]
confirmed: 2026-12-13
---

# Why

The prescribed "Error thrown" assertion form is `expect(() => fn()).toThrow(…)`. When a sweep
removes dead zero-arg wrappers, that shape is usually kept with the reasoning that the bare form
is equivalent at runtime and only drifts from the guide. That reasoning holds for closure callees
only (signals, computed getters, arrow `const`s). A method or function property declared as
`function (this: T) {…}` reads `this` when invoked, and `expect(fn)` invokes `fn` with no receiver:
in strict-mode ESM `this` is `undefined`. `$cleanup` on a store is exactly that shape — its body
runs `deepCleanup(this)`, and `deepCleanup`'s first line is
`if (!obj || !isObjectOrFunction(obj)) return;`. Detached, the call returns before visiting any
member, `expect(data.$cleanup).not.toThrow()` is green, and the test no longer proves that cleanup
ran on nested stores. `$update` reads `this.$snapshot()` and `this[key]` the same way. Treat a
`this`-reading callee as receiver-preserving: keep the wrapper (or call it bound,
`data.$cleanup.bind(data)`), and only bare the shape after confirming the callee is a closure.

# Evidence

Read 2026-12-13, `packages/store/lib/internal/create.ts`: `$cleanup` is installed with
`defineStoreProperty(result, "$cleanup", function (this: Store<T, never>) { const deepCleanup =
(obj: unknown) => { if (!obj || !isObjectOrFunction(obj)) return; … }; deepCleanup(this); }, …)`;
`$update` is `function (this: Store<T, never>, partial)` reading `this.$snapshot()` and
`this[key as keyof T]`. `defineStoreProperty` (`packages/store/lib/internal/utils.ts`) is a bare
`Object.defineProperty` — no bind. Vitest 5's `toThrow` matcher (`node_modules/vitest`,
`def(["toThrow", "toThrowError"], …)`) calls the received function as `obj()`, and its
string/RegExp arm defers to chai's `assert.throws` (`node_modules/chai/index.js`), which calls
`fn()`: both receiverless, so `this` is `undefined` under the store package's ESM strict mode
(`"type": "module"` in `packages/store/package.json`). `packages/store/tests/cleanup.test.ts`
asserts `expect(() => data.$cleanup()).not.toThrow()` — the wrapper there is load-bearing, not
drift. Closure callees bare safely: `packages/core/lib/types.d.ts` `Signal<T>` is a callable with
no `this`, and `packages/core/lib/computed.ts` `computed(...)` returns an arrow closure (no
`this` read).
