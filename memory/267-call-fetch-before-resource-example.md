---
title: Call fetch() before a resource example can show its loading state
description: "`resource(url)` fetches nothing on creation or on first read. The first request starts only through `fetch()`, a key change under `refetchOnKeyChange`, polling, focus or reconnect, or the offline replay, so a doc block that creates a resource and reads `isLoading()` and `data()` in a component renders an empty node until something calls `fetch()`. Put `user.fetch()` directly after the create call and before the mount, then execute the block to confirm its result comment."
tags: [resource, docs, examples, fetch, probe-d, suspense, verification, doc-snippets]
confirmed: 2026-12-15
---
# Why

A resource example that shows `isLoading() ? <p>Loading...</p> : <p>{data()?.name}</p>` reads as if the request starts by itself. It does not. `vp run doc-snippets` only typechecks the block, so a missing `fetch()` passes every guard while a result comment promising the loading state and then a name is false: the branch renders `data()` while it is still `undefined`, an empty element, forever.

The same omission misleads a diagnosis. An untyped `data()` renders `[object Object]` only once a request has produced an object, so a fix that only types the read leaves the comment untrue.

Order matters as well. `fetch()` called after the mount with a fast response never shows the loading state, because the DOM write is batched and lands after the response settles. Call it at creation, before the component mounts.

# Evidence

- `packages/resource/lib/resource.ts` `resource()`: `run(` is reached only from `fetch: (options?: FetchOptions) => run(options?.force ?? false, true)`, the `refetchOnKeyChange` key-change effect, `createPolling`, `createFocus`, `createReconnect`, and the `pauseWhenOffline` replay. The returned handle exposes `data`, `isLoading`, and `isFetching` as plain signals with no subscribe hook.
- `packages/resource/docs/api/resource.mdx` `## Basic Usage`: `user.fetch();` follows the create call, and the gap sentence reads "A new resource fetches nothing until you call `fetch()`."
- `packages/resource/tests/loading.test.ts`: every test starts the request with `r.fetch({ force: true })`.
- Scratch vitest probe under happy-dom, 2026-12-15, `fetch` stubbed to resolve `{ name: "Ada" }` behind a call counter. Typed read with no `fetch()`: `fetch calls=0`, `isLoading()=false`, `<p></p>` at mount and 20 ms later. Untyped read plus an explicit `fetch()`: `<p>Loading...</p>` then `<p>[object Object]</p>`. `fetch()` at creation plus the typed read: `<p>Loading...</p>` then `<p>Ada</p>`. `fetch()` called after the mount: `<p></p>` until the response settled, then `<p>Ada</p>`.
