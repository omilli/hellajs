---
title: Verify concrete class-name and emission claims in css docs by importing @hellajs/css in bare node
description: "Concrete class, animation-name, and cssText() output claims in packages/css docs are checkable in one line by importing the built package in bare node (node --input-type=module -e with @hellajs/css): with no document, registration is state-only, so style()/keyframes() return the real names and cssText() the real emission; importing lib/internal/shared.ts directly fails under bare node."
tags: [docs, css, hash, verification, node]
confirmed: 2026-11-26
---

# Why

Doc examples that print an exact hashed class (`"card-cqknezd"`) or animation name (`"kf-uwtnhf"`) silently rot when the example object changes: the hash covers the object's contents, so any edit to the example's declarations invalidates the printed name. Copying a hash comment from a sibling example is the usual failure route (observed: a rewritten `style()` basic-usage example carried the previous object's hash). An unverifiable-looking claim stays wrong until a reader pastes the code and sees a different class.

# Evidence

`packages/css/lib/internal/shared.ts` — `hash()` is DJB2 re-encoded as bijective base-26 letters; `stringify()` serializes with keys sorted at every depth. Both are dependency-free (`hash` uses no imports; `stringify` only `isObject`), so a `node -e` replication of ~20 lines reproduces them exactly. Verified 2026-11-20: replicating the functions and hashing the style.mdx basic-usage object yields `card-izfpuyv` (correcting a stale `card-cqknezd`); the keyframes spin object yields `kf-uwtnhf`. Direct `node --input-type=module` import of `./packages/css/lib/internal/shared.ts` fails with ERR_MODULE_NOT_FOUND: the package's extensionless internal imports do not resolve under bare node strip-types (only `vp`/vite pipelines resolve them). Simpler check path, verified 2026-11-26 in a worktree with `packages/css/dist` built: `node --input-type=module -e "import { style, keyframes, cssText } from '@hellajs/css'; console.log(style('card', { padding: '1rem', borderRadius: '0.5rem' }), keyframes({ from: { transform: 'rotate(0deg)' }, to: { transform: 'rotate(360deg)' } }))"` run from the worktree root resolves the package through root `node_modules` and printed `card-drokihk kf-uwtnhf`; `registerText` is a no-op without a document (`getSheet` returns undefined), so `cssText()` then returns the exact emitted text (`".card-drokihk {\n  padding: 1rem;\n  border-radius: 0.5rem;\n}"`) for verifying `// Generated:` comments, output order, and empty-after-remove claims. Reset between scenarios with `resetCss(); resetVars();` (both no-op their sheet step without a DOM).
