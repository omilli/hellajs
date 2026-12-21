---
title: Expect $update to throw unknown key for inherited property names too, not only properties added from outside the store
description: The `$update` walk reaches its unknown-key throw whenever `this[key]` is not undefined and the key is neither a registry, reserved, function, nor nested-store key, so an inherited Object.prototype name throws too; the exact condition is a property present on the store that the store never created.
tags: [store, update, unknown-key, inherited, prototype, docs-accuracy, applyUpdate]
confirmed: 2026-12-21
---

# Why

The store `$update` walk reads `this[key]` for every partial key and reaches its final `throw new Error("[store] $update: unknown key \"<key>\"")` when that read is not `undefined` and the key is not in the settable registry, not reserved, not a function property of the initial object, and not a nested store. A name inherited from `Object.prototype` (`toString`, `constructor`, `hasOwnProperty`) satisfies exactly that, so `$update({ toString: 1 })` throws `[store] $update: unknown key "toString"` although nothing added the property. Consequence for docs and audits: "unknown key fires only for a property added from outside the store" is the common case, not the only one; the true condition is "a property present on the store that the store never created". Two neighbors of the same branch: an outside-added property holding `undefined` does NOT throw (the read is `undefined`, so the add-branch materializes it), and a store-created key that was deleted or replaced throws `[store] $update: settable key "<key>" must hold a signal, received undefined` (or `received number`, by `typeof` the replacement) from `applyUpdate`, because `settableKeys.has(key)` is tested before the add-branch; assigning a function to a deleted key makes `$update` call it as the signal setter, with no throw.

# Evidence

`packages/store/lib/internal/create.ts` `$update` loop, branch order: nested-store recursion, `settableKeys.has(key)` then `applyUpdate(current, value, middlewares, key)`, reserved key, initial function key, store key given a non-object value, `current === undefined` add-branch, else the unknown-key throw. `packages/store/lib/internal/utils.ts` `applyUpdate` throws `` `[store] $update: settable key "${key}" must hold a signal, received ${typeof target}` `` when the target is not callable.

Executed 2026-12-21 under node against the built `packages/store/dist` (`store` is ESM, so property assignment runs in strict mode):

- `store({ count: 0 }).$update({ toString: 1 })` prints `[store] $update: unknown key "toString"`; `{ constructor: 1 }` prints `[store] $update: unknown key "constructor"`.
- `Object.assign(store({ count: 0 }), { p: undefined }).$update({ p: 2 })` does not throw.
- `const a = store({ count: 0 }); delete a.count; a.$update({ count: 7 })` throws `[store] $update: settable key "count" must hold a signal, received undefined`.
- `Object.defineProperty(b, "count", { value: 42, enumerable: true, configurable: true, writable: true }); b.$update({ count: 5 })` throws `[store] $update: settable key "count" must hold a signal, received number`.
- `const c = store({ count: 0 }); c.x = 5; c.$update({ x: 6 })` throws `[store] $update: unknown key "x"`.

Pinning tests agree: `packages/store/tests/future.test.ts` "still throws on externally-replaced properties" expects `[store] $update: unknown key "x"` for a property the store never created, and `packages/store/tests/update.test.ts` "throws on update through a composed wrapper whose leaf was externally replaced" expects `[store] $update: settable key "value" must hold a signal, received number` for a replaced store-created leaf.
