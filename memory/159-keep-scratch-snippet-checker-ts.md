---
title: Keep a scratch snippet checker TS-free as .mjs under node_modules
description: "Node refuses to type-strip any .ts under node_modules (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING), so a per-file doc-snippets checker saved under node_modules/.cache must be plain .mjs with no TS syntax (no `as const`, no `!` non-null assertions, no parameter annotations) even though it imports the .ts pipeline from scripts/snippets/."
tags: [doc-snippets, scratch, node, type-stripping, node_modules, mjs, verification, sweep]
confirmed: 2026-12-13
---

# Why

`scripts/doc-snippets.ts` takes no CLI filter and always checks the full repo corpus (including tutorial docs). When writing a targeted per-file or per-package scratch checker directly over the shared pipeline (`scripts/snippets/blocks.ts`, `emit.ts`, `tsc.ts`: `extractBlocks`, `splitImports`, `isExecutableBlock`, `EXTERNAL_IMPORT_RE`, `emitModules`, `typecheckDir`, plus `scripts/utils/index.ts`), placing the entry file under `node_modules/` (such as `node_modules/.cache/`) hits Node's loader restriction: Node hard-refuses `.ts` type-stripping for any path under `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), and renaming to `.mjs` does not strip types either (`as const`, non-null `!`, and type annotations are `SyntaxError`s). Either keep any scratch script under `node_modules/` completely TS-free `.mjs` (it can still import `.ts` modules from `scripts/` outside `node_modules`), or place a `.ts` scratch script in a gitignored directory outside `node_modules` such as repo-root `.cache/`.

# Evidence

Verified on Node v26.5.0: `node node_modules/.cache/<script>.ts` fails with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`; a `.mjs` file under `node_modules/.cache/` fails on `as const` (`SyntaxError: Unexpected identifier 'as'`) and on `lines[0]!.trim()` (`SyntaxError: Unexpected token '!'`). A TS-free `.mjs` under `node_modules/.cache/` importing `../../scripts/snippets/{blocks,emit,tsc}.ts` and `../../scripts/utils/index.ts` (`projectRoot`, `packagesDir`, `walkFiles`) runs cleanly (`checked 46 docs, 218 blocks (0 findings)` over `packages/headless/docs/`), while a `.ts` script under gitignored `.cache/` outside `node_modules` runs with `as const` and `!` intact. `scripts/snippets/tsc.ts::typecheckDir` maps whichever `packages` list the caller passes to `packages/<pkg>/lib/`; `scripts/doc-snippets.ts` and `scripts/skills-check.ts` pass `PACKAGES = ["core", "dom", "css", "resource", "router", "store", "ssr"]`, so mirroring that list resolves `@hellajs/headless` through the workspace symlink `node_modules/@hellajs/headless` to `packages/headless/dist/*.d.ts` (build `headless` dist first, or include `"headless"` in `packages`).
