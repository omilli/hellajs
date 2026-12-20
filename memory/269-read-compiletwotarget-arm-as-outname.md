---
title: Read a compileTwoTarget arm as the outName binding itself, never as an exports object
description: '`runCompiledModule(code, modules, returnName)` in `utils/test-helpers.js` returns the binding named `returnName`, so `compileTwoTarget(source, MODULES, "App")` in `packages/dom/tests/helpers.tsx` yields `{ server: App, client: App }` — the component functions — and the declared `Record<string, unknown>` arm type lets a `.App` deref typecheck and fail at runtime (`TypeError: App is not a function`); dereference `.App` only for sources that end in `const __out = { App, … }` (the `twoTarget*` wrappers'' default `outName`).'
tags: [discovery, tests, dom, compileTwoTarget, runCompiledModule, outName, two-target, hydrate, types, worker]
confirmed: 2026-12-17
---

# Why

`compileTwoTarget(source, modules, outName)` is a thin pass-through: each arm is whatever
`runCompiledModule` returns for `outName`. The three `twoTarget*` wrappers read `server.App`
only because their sources export an object (`const __out = { App, count }`). A fixture whose
source defines just `const App = …` and calls `compileTwoTarget(source, MODULES, "App")` gets
the component function itself, and the helper's `Record<string, unknown>` return type erases
the difference — `tsc` accepts `server.App` (every key is `unknown`) and the test fails at
runtime instead. A reader arriving from `twoTargetContainer` writes `.App` by analogy.

# Evidence

- `utils/test-helpers.js` `runCompiledModule(code, modules, returnName)`: JSDoc "evaluates the
  body and returns `returnName`"; tail
  `new Function(...names, `"use strict";${body}\n;return ${returnName};`)`.
- `packages/dom/tests/helpers.tsx` `compileTwoTarget`: the server arm is
  `runCompiledModule(await compileJsx(source), { ...modules, __HELLA_ARM: "server" }, outName)`,
  the client arm the `{ target: "dom" }` compile with the same `outName`; `outName = "__out"` by
  default.
- `packages/dom/tests/hydrate-imperative.test.ts`: fixtures declare only `const App = …`, the
  tests call `compileTwoTarget(fixture.source, MODULES, "App")`, and the local `renderServer` /
  `hydrateImperative` wrappers take `server` / `client` directly.
- 2026-12-16, that file reading `server.App` / `client.App`:
  `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/dom/tests` printed
  `Tests 17 failed | 502 passed (519)` (`TypeError: App is not a function`, plus
  `[dom] TypeError: fn is not a function`); with the arms passed directly, `vp run coverage dom`
  exited 0 (54 files, 519 tests).
