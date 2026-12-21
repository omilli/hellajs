---
title: "Clear a test file's own Web Storage keys in afterEach: they survive resetTestState() and cross test files under isolate: false"
description: "window.localStorage and window.sessionStorage belong to the one happy-dom window a vitest fork keeps across its files (pool: forks, isolate: false), and resetTestState() never touches them, so a key a test writes survives into every later file in that fork whenever an assertion fails before the test's own clear; a per-file afterEach removing exactly the keys the file writes is the guide-compliant local fix."
tags: [tests, vitest, isolate, forks, happydom, localStorage, sessionStorage, web-storage, resetTestState, afterEach, shared-state, leak, discrimination]
confirmed: 2026-12-21
---

# Why

A test that ends with `storage.clear()` or `adaptor.clear()` cleans up only when every
assertion before it passes. Under `isolate: false` the whole fork shares one `window`, so a
failing test leaves its keys behind for every later file that fork runs: a later file's
`getItem` reads stale data, or a "starts empty" assumption fails far from its cause.
`resetTestState()` resets the DOM body, the dom/headless/css/resource/router module state, the
resource cache config and the online flag; Web Storage is not in that list, so the prescribed
`beforeEach` does not reach it. The local fix `guides/tests.md` §afterEach sanctions is an
`afterEach` that removes the file's own keys, because hooks run after a failing test too.
Extending `resetTestState()` itself to clear both storages is a cross-package decision (every
package's suites share `utils/test-helpers.js`), never a per-file fix.

# Evidence

2026-12-21, vitest 5.0.4, happy-dom 20.14.6. Root `vite.config.ts` test block: `pool: "forks"`,
`isolate: false`. `utils/test-helpers.js`
`export function resetTestState(html = '<div id="app"></div>')` assigns `document.body.innerHTML`,
calls `resetDom`, `resetHeadless`, `resetCss`, `resetVars`, `resetResource`, `resetRouter`,
`resourceCache.setConfig(...)`, dispatches `new Event("online")` on `window` and removes every
`<style>` element; it contains no `localStorage` / `sessionStorage` access. Empirical repro, a
two-file scoped run `./node_modules/.bin/vp test packages/store/tests/persist-adaptors.test.ts
<probe>.test.ts --no-file-parallelism --reporter=verbose` (order read off the log: the adaptor
file, then the probe) where the adaptor file carried an injected test doing
`window.localStorage.setItem("hella-persist-local", "leaked"); expect(true).toBe(false);` and the
probe asserted `getItem("hella-persist-local")` is null: on the file without hooks the probe
failed `expected 'leaked' to be null`; with
`afterEach(() => { window.localStorage.removeItem("hella-persist-local"); })` on the same file the
probe passed while the injected test still failed.
`packages/store/tests/persist-adaptors.test.ts` carries the `beforeEach(() => { resetTestState(); })`
plus the three-key `afterEach`.
