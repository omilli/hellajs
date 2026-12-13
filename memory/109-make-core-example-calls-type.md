---
title: Make core-example calls type-invalid via wrong-typed EqualsOptions, never arity - signal has a 2-arg overload
description: "`signal(1, 2)` fails tsc with TS2559 (2 has no properties in common with EqualsOptions<number>), not an arity error — `signal<T>(initialValue, options)` absorbs a second positional arg, so 2-arg type-invalid probe/Incorrect examples fail on the wrong-typed `EqualsOptions` argument."
tags: [core, signal, tsc, typecheck-probe, incorrect-examples, overloads]
confirmed: 2026-12-13
---

# Why

When a verification probe or an intentionally-wrong example needs a `@hellajs/core` call that FAILS typecheck (bad-example gates, Incorrect-fence red checks), an extra positional argument does not produce "Expected 1 arguments" — `signal` declares `signal<T>(): Signal<T | undefined>`, `signal<T>(initialValue: T): Signal<T>`, AND `signal<T>(initialValue: T, options: EqualsOptions<T>): Signal<T>`, so `signal(1, 2)` binds the 2-arg overload and fails on the argument TYPE instead: `TS2559: Type '2' has no properties in common with type 'EqualsOptions<number>'`. Related API-shape trap when authoring the VALID side: the returned signal is a callable accessor (read `count()`, write `count(next)`) — there is no `.get()`/`.set()` (`TS2339: Property 'get' does not exist on type 'Signal<number>'`).

# Evidence

- Overloads at `packages/core/lib/signal.ts` (three signatures; implementation `signal<T>(initialValue?: T, options?: EqualsOptions<T>)`); callable `Signal<T>` (`(): T` / `(value: T): void`, no `.get()`/`.set()`) and weak-type `EqualsOptions<T>` (`equals?: (oldValue: T, newValue: T) => boolean`) at `packages/core/lib/types.d.ts`, mirrored in `packages/core/dist/signal.d.ts` and `packages/core/docs/api/signal.mdx`.
- Throwaway tsc probe (`./node_modules/.bin/tsc` 7.0.2 via `scripts/snippets/tsc.ts` `writeTsconfig`, `@hellajs/core` path-mapped): `import { signal } from "@hellajs/core"; const count = signal(1, 2);` reds `error TS2559: Type '2' has no properties in common with type 'EqualsOptions<number>'.` (a third positional arg `signal(1, 2, 3)` is needed for arity `TS2554: Expected 0-2 arguments, but got 3.`).
- Same run, wrong read API: `count.get()` reds `error TS2339: Property 'get' does not exist on type 'Signal<number>'.`; the callable forms `count()` and `count(2)` are clean.
