---
title: Read a synchronous state claim before the probe postlude's first await
description: "A doc result comment that claims a state holds from one line until an event (`userResource.fetch(); // isLoading() is true from here until the user arrives`) is verified by reading the flag synchronously right after that line; a postlude opening with any `await` (even `setTimeout(0)`) lets an immediately-resolving fetch stub settle first, so the probe prints `isLoading() false` with the effect's log already present and a true comment reads as false."
tags: [resource, docs, probe, result-comments, isLoading, fetch, synchronous, await, stubs]
confirmed: 2026-12-20
---
# Why

Probe drivers for doc blocks append a postlude after the block and usually open it with an `await`, so deferred output (effects, custom-element mounts, batched flushes) lands before the read. That habit inverts the reading for a synchronous claim. `resource()` sets `isLoading(true)` synchronously when `fetch()` is called with no data, and a stub resolves within the same tick's microtasks; a postlude that awaits anything before reading sees the settled state. The probe then reports the loading flag as `false` and the effect's log as already emitted, which reads as a false comment although the comment is true. Read first, await after: one synchronous read per claim, then the wait for the settled state.

# Evidence

2026-12-20, Node v26.5.0, `@hellajs/resource` built `dist/`, the `### Basic Usage` block of `packages/resource/README.md` extracted to a gitignored `.cache/` `.mts` with the browser-global stubs and a Promise-returning `fetch` stub resolving `{ name: "Ada" }` at once. Postlude opening with `await new Promise((r) => setTimeout(r, 0))`: printed `isLoading right after fetch(): false`, logs `["User: Ada"]`. Postlude reading before any `await`: `isLoading synchronously after fetch(): true`, logs `[]`; after a 150 ms wait: `false`, logs `["User: Ada"]` (one log in all). Source: `packages/resource/lib/resource.ts` `run` request phase, `const hasData = untracked(rawData) !== undefined; handleError(undefined, !hasData, true);`, with `handleError`'s `isLoading(loading ?? false)` and the success and error paths resetting it through `isLoading(false)`.
