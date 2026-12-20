---
title: Stub window listeners, navigator, and a Promise-returning fetch before running resource doc blocks under node
description: >
  Executing an `@hellajs/resource` doc block under plain node against the built `dist/` needs four stubs installed before the dynamic import, and each missing one fails as a false doc defect: `globalThis.window = globalThis` (else `run()` returns at its `hasWindow()` guard, nothing fetches, `data()` stays `undefined` with no error), no-op `addEventListener` and `removeEventListener` on it (the module registers `online`/`offline` listeners at import once `window` exists, so the import throws without them), `Object.defineProperty(globalThis, "navigator", { value: { onLine: true }, configurable: true, writable: true })` (Node 26 ships a getter-only `navigator` with no `onLine`, so `onlineStatus` reads `undefined` and a plain assignment throws in ESM or silently no-ops), and a `fetch` that returns a Promise (the doc fetchers call `fetch(...).then`; a bare object makes the fetcher throw, which the resource records as a failed request).
tags: [resource, docs, examples, node, stub, window, navigator, fetch, probe, verification, result-comments, dist]
confirmed: 2026-12-20
---

# Why

Confirming a `@hellajs/resource` doc block's result comments means executing it under plain node against the built `dist/`; `vp run doc-snippets` only typechecks. Plain node has no `window`, no `addEventListener`, no Promise-returning `fetch`, and its `navigator` has no `onLine`. Each gap fails in a way that reads as a doc defect rather than a stub defect.

Without `window`, `run()` returns at its first statement, so no request starts: the block prints `data() === undefined` with no error, which looks like a false result comment. Once `window` is stubbed, the module itself registers `online` and `offline` listeners at import, so a `window` without `addEventListener` throws during the import. A `fetch` stub that returns a bare object makes the fetcher's `fetch(...).then(...)` throw a `TypeError`, which the resource records as a failed request (`error()` set), not as a stub error. Without a `navigator` override, `onlineStatus` initializes to `undefined` and `resourceCache.isOnline()` stays falsy for the whole process, so a `pauseWhenOffline` block defers forever.

Recipe, installed before the dynamic `import("@hellajs/resource")`:

```js
globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
Object.defineProperty(globalThis, "navigator", {
  value: { onLine: true },
  configurable: true,
  writable: true,
});
globalThis.fetch = (input, init) =>
  Promise.resolve({ ok: true, status: 200, json: async () => structuredClone(payload) });
```

Return a fresh clone from `json()` on every call, as a real server does, so repeated fetches do not hand the resource the same object reference. Use `Object.defineProperty` for `navigator`: on Node 26 the global is a getter-only accessor, so an ESM assignment throws and a sloppy-mode assignment silently does nothing.

# Evidence

2026-12-20, Node v26.5.0, `@hellajs/resource` built `dist/`, one scenario per process (the online status is read at module load):

- No `window` stub: `resource(() => fetch("/x").then((res) => res.json()))`, then `await r.fetch({ force: true })` printed `fetch calls: 0 | data: undefined | error: undefined`.
- `window` stubbed as `globalThis` without `addEventListener`: the import threw `TypeError: window.addEventListener is not a function` from `packages/resource/dist/resourceCache.js`.
- `fetch` stub returning a bare object with a `json()` method: the same resource printed `fetch calls: 1 | data: undefined | error: [object Object]`.
- `navigator` untouched: `resourceCache.isOnline()` printed `undefined`; after the `Object.defineProperty` override it printed `true`.
- `Object.getOwnPropertyDescriptor(globalThis, "navigator")` reported `get: function`, `set: undefined`, `configurable: true`; `node --input-type=module -e 'navigator = { onLine: true }'` threw `TypeError: Cannot set property navigator of #<Object> which has only a getter`.
- Source: `packages/resource/lib/resource.ts` `run` opens with `if (!hasWindow()) return;`. `packages/resource/lib/resourceCache.ts` has `let onlineStatus = hasNavigator() ? navigator.onLine : true;` at module scope and, under `if (hasWindow())`, `window.addEventListener("online", handleOnline)` plus the matching `offline` registration; `isOnline: () => onlineStatus`.
- Passing run: the `typescript` tour block of `packages/resource/resource-comparison.md` (§11 "Ergonomics & Syntax"), extracted to a gitignored `.cache/` `.mts`, ran under `node` with these stubs on a PATCH 200 and a PATCH 500 path (exit 0 both): `await user.fetch()` resolved to data, `user.abort()` reset `data()` to `undefined`, `writer.mutate()` rejected with the 500 message.
