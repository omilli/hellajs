---
title: Expect load-time window listeners to stay reachable across test files in a vitest fork
description: 'Under the root `vite.config.ts` test block (`pool: "forks"`, `isolate: false`) a vitest worker keeps one `window` and one module registry across the test files it runs: a listener a package registers on `window` at module load stays live for every later file in that worker, a `window.dispatchEvent(...)` from a later file `beforeEach` reaches it, and a module-level flag such a listener flips survives file boundaries until something dispatches the restoring event.'
tags: [tests, vitest, isolate, forks, happy-dom, window, listeners, module-state, reset, discrimination]
confirmed: 2026-12-20
---

# Why

Packages register their `window` listeners once, at module load
(`window.addEventListener("online", ...)`), and flip a module-level flag from the handler. With
`isolate: false` the module registry is shared per fork, so the listener is registered during the
first file that imports the package and never again. Two questions decide whether a shared
`beforeEach` reset can restore such a flag by dispatching a synthetic event: does the flag survive
into later files (yes — it is module state), and does a dispatch in a later file reach that early
listener (yes — the worker's `window` is the same object). Getting either wrong yields a restore
that silently never fires, or per-file `afterEach` hooks re-asserting state a shared helper already
covers.

# Evidence

2026-12-20, vitest 5.0.4, happy-dom 20.14.6. `packages/resource/lib/internal/online.ts` registers
the listeners on `window` inside `if (hasWindow()) { ... }` at module scope
(`window.addEventListener("online", () => setOnline(true))`, `"offline"` likewise); `onlineStatus`
is a module-level `let` there, and `resetOnline()` clears the subscribers and leaves the flag
untouched. (Until base `1303efe9`, 2026-12-20, the same code sat in
`packages/resource/lib/resourceCache.ts` as `handleOnline` / `handleOffline`.) A scratch run of
`./node_modules/.bin/vp test --no-file-parallelism` over three files —
`packages/resource/tests/offline-pausing.test.ts`, a scratch file whose only test dispatches
`new Event("offline")` and asserts `resourceCache.isOnline()` is `false`, then a scratch file with
`beforeEach(() => { resetTestState(); })` and one test asserting `resourceCache.isOnline()` is
`true` — failed the third file with `expected false to be true` while `resetTestState()`
(`utils/test-helpers.js`) dispatched no `online` event: the flag crossed two file boundaries. With
`window.dispatchEvent(new Event("online"))` added to `resetTestState()` the same run passed
(3 files, 8 tests): the dispatch ran on the third file's `window` and reached the listener
registered in the first file.

Re-verified the same day on the `internal/online.ts` form with a two-file pair (a scratch file
dispatching `offline`, then the probe), execution order read off `--reporter=verbose`: pre-fix
exit 1 `expected false to be true`, post-fix exit 0.
