---
title: "Build own keys dynamically for an own-key-count probe: a declared class field defines the key even when unassigned"
description: "A class field declaration with no initializer (`class Bag { a: number; b?: number }`) still defines the own key with `undefined` (ES class-field define semantics; TS target ESNext implies `useDefineForClassFields: true`), so every instance of a declared-field fixture owns the same keys and two such instances can never differ in `Object.keys` length; a probe meant to flip an own-key-count comparison arm (the `aKeys.length !== bKeys.length` return in `packages/store/lib/internal/draft.ts` `structurallyEqual`) must build its keys at runtime instead: `constructor(props: Record<string, number>) { Object.assign(this, props) }`."
tags: [store, tests, structurallyEqual, class-fields, useDefineForClassFields, own-keys, coverage, probe, fixture]
confirmed: 2026-12-21
---

# Why

An own-key-count arm flips only when the two compared objects differ in `Object.keys` length. The natural fixture, a class with one required and one optional declared field instantiated with and without the optional value, owns both keys on every instance because the declaration alone defines the property (enumerable, value `undefined`). The two instances therefore always share one key count: the arm never flips, the branch stays at zero in the istanbul counts, and a test written around such a fixture passes for a reason unrelated to the arm it names. A class instance reaches this arm through the public API because a non-plain-object leaf is materialized as one signal whose `"structural"` comparator is `structurallyEqual`.

# Evidence

2026-12-21, `node --input-type=module -e` under Node's type stripping: `class Declared { a; constructor() {} }` → `Object.keys(new Declared())` prints `["a"]`; `class Assigned { constructor() { Object.assign(this, { a: 1 }); } }` prints only the assigned keys. `tsconfig.json` sets `"target": "ESNext"`, so TypeScript's `useDefineForClassFields` defaults to true and the type-stripped field keeps the same semantics.

Source the same date, `packages/store/lib/internal/draft.ts` `structurallyEqual`: after the built-in and array cases it returns false at `if (Object.getPrototypeOf(a) !== Object.getPrototypeOf(b)) return false;`, then at `if (aKeys.length !== bKeys.length) return false;` over `Object.keys` of both operands; `packages/store/lib/internal/create.ts` `materializeKey` routes a value that is neither function, plain object, nor collection to a signal created with `equals: structurallyEqual` under the `"structural"` preset.

Runtime reading the same date, `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/store/tests --coverage --coverage.include='packages/store/dist/internal/*.js' --coverage.reporter=json`, file `packages/store/dist/internal/draft.js`: the own-key-count arm read 0 until a `test.each` row wrote `new Bag({ a: 1, b: 2 })` over `new Bag({ a: 1 })` through `equals: { value: "structural" }` with `Bag` assigning `props` onto `this`; the file then reported 119/119 statements and 76/76 branch arms.
