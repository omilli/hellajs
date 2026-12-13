---
title: Type null-skip resource keys by widening the fetcher parameter
description: "A resource key that can be null (the skip-fetch gate) fails TS2769 against a typed `(id: number)` fetcher - K is inferred from the fetcher and `Fetcher<T, K>` is contravariant in K, so the fetcher parameter must include null (`(id: number | null)`)."
tags: [resource, key, null, generics, skills-check, fences, best-practices-skills]
confirmed: 2026-12-13
---

# Why

`resource<T, K = undefined, TTransformed = T>` infers `K` from `Fetcher<T, K>` (`(key: K) => Promise<T>`): an annotated `(id: number) => Promise<T>` pins `K` to `number`, so `key: userId` or `key: () => userId()` over `signal<number | null>` passes `number | null` where `K` (`number`) is expected - `TS2769: No overload matches this call`. Passing explicit `resource<T, number | null>(fetcher, ...)` also fails `TS2769` because `Fetcher<T, K>` is contravariant in `K` (`number | null` is not assignable to `number`). The null-skip behavior (auto-fetches skipped under `refetchOnKeyChange: true` while an explicit key resolves to `null`/`undefined`) needs `null` in `K`, so a typed fetcher must widen its parameter to `(id: number | null) => Promise<T>` (the fetcher never actually receives `null` while the auto-fetch gate holds; the package's own test for this behavior types the fetcher `(id: number | undefined)` with a `signal<number | undefined>`). Applies to `resource()` call sites and typechecked doc/skill fences alike.

# Evidence

- `packages/resource/lib/resource.ts` (`resource` overload + `hasExplicitKey` / `keyVal != null` guard in the `refetchOnKeyChange` effect) and `packages/resource/lib/types/resource.d.ts` (`Fetcher<T, K> = (key: K) => Promise<T>`, `ResourceOptions.key?: (() => K) | K`).
- `packages/resource/tests/fetching.test.ts` test `"skips fetch when key is undefined or null"` (`signal<number | undefined>` + `(id: number | undefined)` fetcher).
- `.agents/skills/resource-best-practices/rules/res-reactive-key-fetch.md` types `fetchPosts` as `async (id: number | null): Promise<Post[]>` with `key: userId` over `signal<number | null>(null)`.
- `./node_modules/.bin/vp run skills-check` (2026-12-13): checked 13 skills, 209 rule files, 209 blocks (0 findings); verified with `tsc` 7.0.2 that narrowing the fetcher to `(id: number)` fails `TS2769: No overload matches this call` for `key: userId`, `key: () => userId()`, and explicit `resource<Post[], number | null>(...)`.
