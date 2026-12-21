---
title: "Read an optional store key with data.a?.(), never a bare call: an optional key keeps Store<T>[key] possibly undefined"
description: A store typed with an optional key (`store<{ a?: number; b: number }>`), the shape a draft test needs so `delete draft.a` type-checks, maps that property to `Signal<T | undefined> | undefined`; read it through `data.a?.()` or `$snapshot()`, never a bare `data.a()`.
tags: [store, typescript, tests, optional-key, TS2722, draft]
confirmed: 2026-12-21
---
# Why

`Store<T>` is a homomorphic mapped type, so an optional key in the type parameter stays optional on the store: `data.a` is typed possibly `undefined` even when the initial object supplied a value and a signal exists at runtime. A bare `data.a()` fails the lint typecheck with TS2722 ("Cannot invoke an object which is possibly 'undefined'"), turning `vp run lint` red and costing a full gate round-trip. The optional shape is itself forced: `delete draft.a` on a required property is TS2790 under `strict`, so a `$update` draft-removal scenario can only be typed with an optional key, which then makes every read of that key optional too.

# Evidence

`packages/store/lib/types.d.ts` `Store<T>`: `[K in keyof T]` over `T[K]` (homomorphic mapping preserves the `?` modifier). `packages/store/tests/draft.test.ts` "accepts a draft that removes a key and reassigns it" and "accepts a draft that assigns undefined to a key": `vp run lint` reported 2 x TS2722 on `expect(data.a())`, and 0 errors after the reads became `data.a?.()` (2026-12-21).
