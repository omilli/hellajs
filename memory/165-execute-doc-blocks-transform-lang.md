---
title: Execute doc blocks with transform lang tsx, prepended imports, and an awaited console capture
description: "Probe D for package-doc blocks: call hellajs-compiler transform with lang tsx (utils/test-helpers.js compileJsx hardcodes lang jsx, so every annotation and non-null ! fails to parse), prepend the imports later same-page blocks omit (runCompiledModule binds only names the block imports), and await the run inside the console capture (a sync captureLog restores console at the run's first await and records nothing)."
tags: [doc-snippets, probe-d, docs, blocks, transform, tsx, compileJsx, runCompiledModule, happy-dom, console, verification]
confirmed: 2026-12-01
---

# Why

Executing a doc block's result comment means compiling the block's real text at the dom target and running it under happy-dom, then matching stdout line by line and in order. Four construction facts each cost a probe iteration before the comments could be verified:

1. `utils/test-helpers.js compileJsx(source, options)` passes `lang: "jsx"` to `transform`, so oxc never strips TS: a `(props: { ... })` annotation, an `as HTMLInputElement`, a `signal<T[]>(...)` generic, or a `!` fails with `[hellajs-compiler] Unexpected token`. Call `transform(source, { filename: "probe.tsx", lang: "tsx", target: "dom" })` directly; it returns `null` for JSX-free `js` blocks, which then run uncompiled through `runCompiledModule`.
2. `runCompiledModule` strips import statements and binds ONLY the names each statement imports. `guides/docs.md` §Import Style lets later blocks on a page omit imports the first block showed, so a block like `element("my-slider", ...)` or `<Transition ...>` references `element`/`Transition` with no import. Prepend the missing `import { ... } from "@hellajs/dom"` lines (one merged statement per specifier) to the probe source, or the deferred render throws a ReferenceError that surfaces as an empty element with no log.
3. A `console.log` capture must `await fn()` before restoring `console`; a synchronous wrapper restores it at the run's first `await import("hellajs-compiler")`, after which every log the block emits is missed (the DOM state assertions still pass, which hides the cause).
4. A dynamic root (`<Portal>`, `<Lazy>`) mounted directly (`mount(<Portal .../>`, `mount(App)` where `App` returns `<Lazy/>`) has no parent element: Portal throws `Cannot read properties of undefined (reading 'appendChild')` and mount rejects Lazy with `hand-built HellaNode input is not supported`. Nest them in an element (`<div><Portal/></div>`), as every doc example does.

Also: a one-off per-file strict-tier check runs as a plain `.ts` under gitignored `.cache/` (outside `node_modules`, so strip-types applies) importing `scripts/snippets/{blocks,emit,tsc}.ts` directly, mirroring `scripts/doc-snippets.ts checkTier`; it re-checks one page in seconds where the repo-wide `vp run doc-snippets` takes minutes.

# Evidence

2026-12-01, dom docs code-example sweep (worktree `../hellajs-wt/plans-code-examples`): scratch `packages/dom/tests/__probe.test.ts` and `__probe2.test.ts` (deleted after) reached 30/30 green over 32 result comments once the four facts were applied; each failure mode above was observed verbatim before its fix (`Unexpected token (4:47)` on `querySelector("button")!`, `ReferenceError: Transition is not defined`, `logs: []` with correct DOM state, `reading 'appendChild'` on a root Portal). `utils/test-helpers.js compileJsx` read at its `lang: options?.target ?? "ast"` call; `plugins/compiler/src/pipeline.mjs` `SUPPORTED_LANGS = new Set(["js", "jsx", "ts", "tsx"])` confirms `lang: "tsx"` is accepted.
