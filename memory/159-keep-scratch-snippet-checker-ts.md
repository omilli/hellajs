---
title: Keep a scratch snippet checker TS-free as .mjs under node_modules
description: "Node refuses to type-strip any .ts under node_modules (ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING), so a per-file doc-snippets checker saved under node_modules/.cache must be plain .mjs with no TS syntax (no `as const`, no `!` non-null assertions, no parameter annotations) even though it imports the .ts pipeline from scripts/snippets/."
tags: [doc-snippets, scratch, node, type-stripping, node_modules, mjs, verification, sweep]
confirmed: 2026-11-27
---

# Why

A sweep unit that adds ~200 example blocks wants a per-file strict-tier check instead of a 2-minute repo-wide `vp run doc-snippets` per batch. The shared pipeline is importable (`scripts/snippets/blocks.ts`, `emit.ts`, `tsc.ts`: `extractBlocks`, `splitImports`, `isExecutableBlock`, `EXTERNAL_IMPORT_RE`, `emitModules`, `typecheckDir`), but the entry file has to live on gitignored scratch space such as `node_modules/.cache/`. Node's type-stripping loader hard-refuses `.ts` files inside `node_modules` (`ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`), and renaming to `.mjs` does not strip types either: `as const`, `x!`, and `lines[i]!` are SyntaxErrors. Three round-trips were spent converting a working `.ts` draft one syntax error at a time.

# Evidence

2026-11-27, headless docs sweep worktree: `node node_modules/.cache/hl-snippets.ts` failed with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`; the `.mjs` rename then failed on `as const` (`Unexpected identifier 'as'`) and on `lines[i]!` (`Unexpected token '!'`). The TS-free `.mjs` (imports from `../../scripts/snippets/*.ts` and `../../scripts/utils/index.ts`, `projectRoot` from there) ran clean: `checked 46 docs, 219 blocks (6 findings)`, the 6 findings being the pre-existing frozen-fence diagnostics in `api/toast.mdx`. `typecheckDir` maps only core/dom/css/resource/router/store/ssr to lib sources; `@hellajs/headless` resolves through `node_modules/@hellajs/headless` to the package's built `dist/*.d.ts`, so build the package's dist first.
