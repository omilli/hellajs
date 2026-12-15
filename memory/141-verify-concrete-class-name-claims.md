---
title: Verify concrete class-name and emission claims in css docs by importing @hellajs/css in bare node
description: "Concrete class, animation-name, and cssText() output claims in packages/css docs are checkable in one line by importing the built package in bare node (node --input-type=module -e with @hellajs/css): with no document, registration is state-only, so style()/keyframes() return the real names and cssText() the real emission; importing lib/internal/identity.ts directly fails under bare node."
tags: [docs, css, hash, verification, node]
confirmed: 2026-12-15
---

# Why

Doc examples that print an exact hashed class (`"card-cqknezd"`) or animation name (`"kf-uwtnhf"`) silently rot when the example object changes: the hash covers the object's contents, so any edit to the example's declarations invalidates the printed name. Copying a hash comment from a sibling example is the usual failure route (observed: a rewritten `style()` basic-usage example carried the previous object's hash). An unverifiable-looking claim stays wrong until a reader pastes the code and sees a different class.

# Evidence

`packages/css/lib/internal/identity.ts` — `hash()` is DJB2 re-encoded as bijective base-26 letters; `stringify()` serializes with keys sorted at every depth (`hash` uses no imports; `stringify` only `isObject` from `./core`). Direct `node --input-type=module` import of `./packages/css/lib/internal/identity.ts` fails with `ERR_MODULE_NOT_FOUND` on `./core`: the package's extensionless internal imports do not resolve under bare node strip-types (only `vp`/vite pipelines resolve them).

With `packages/css/dist` built, `node --input-type=module -e "import { style, keyframes, cssText } from '@hellajs/css'; console.log(style('card', { padding: '1rem', borderRadius: '0.5rem' }), keyframes({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } }))"` run from the repo root resolves `@hellajs/css` through root `node_modules` (`packages/css/dist/index.js`) and prints `card-drokihk kf-uwtnhf` (matching `packages/css/docs/api/style.mdx` and `packages/css/docs/api/keyframes.mdx`). Without a document, `upsertRule` (`packages/css/lib/internal/sheet.ts`) is a no-op because `getSheet` returns `undefined` when `!hasDocument()`, while `registerText` (`packages/css/lib/internal/injection.ts`) still populates `injectedMap` (and `applyRules` in `packages/css/lib/internal/vars.ts` populates `scopedVarsRulesMap` while `vars()` skips `createVarsEffect`), so `cssText()` returns the exact emitted text (e.g. `".card-drokihk {\n  padding: 1rem;\n  border-radius: 0.5rem;\n}"` for that `style()` call alone, or blank-line-separated blocks across calls) for verifying `// Generated:` comments, output order, and empty-after-remove claims (`deregisterText` decrements `injectedMap` on both platforms while `removeRule` no-ops via `getSheet`). Reset between scenarios with `resetCss(); resetVars();` (`resetSheet` gates DOM clearing on `hasDocument()`).
