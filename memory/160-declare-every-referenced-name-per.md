---
title: Declare every referenced name per doc block after a smallest-first cut
description: "doc-snippets' strict tier concatenates a doc's same-language blocks into one module with later blocks nested in earlier scope, so a big opener block silently supplies component names to every continuation block below it; cutting that opener to the smallest complete example (the sweep's first move) leaves those blocks with TS2304 Cannot find name, and the fix is to declare the names in each block that uses them, not to restore the opener."
tags: [doc-snippets, docs, sweep, strict-tier, TS2304, blocks, self-contained, smallest-first]
confirmed: 2026-12-13
---

# Why

A concept page's opener often declares every component the page will use (`const AdminPanel = ...`, `const Feed = ...`), and the later sections write only their `router({ ... })` call. `vp run doc-snippets` emits all same-language blocks of one doc into one module, nesting each block inside the previous block's scope, so those later blocks typecheck against the opener's declarations. The plain-language sweep cuts the opener to one signal, one route, one handler, and the strict tier then reports `TS2304: Cannot find name 'AdminPanel'` in blocks whose code did not change. Reverting the cut defeats the sweep; the correct fix is to make each block that uses a component declare it (with its imports), which is also what the guide asks for the reader (each block self-contained). Budget the extra lines: a concept page recovers most of the prose it cut as block setup.

# Evidence

Mechanism: `scripts/snippets/emit.ts` `emitModules` joins a doc's block bodies with `"\n{\n"`, so each block opens a brace inside the previous block's scope (the emitted module for `packages/router/docs/concepts/routing.mdx` reads `});`, then `{`, then the next `// AUDITSRC` breadcrumb). `guides/docs.md` states the same rule: "Every other block is nested inside the previous block's scope, so a later block referencing an earlier block's name still typechecks and a repeated name shadows instead of colliding: the tool cannot enforce self-contained blocks, keep each one self-contained for the reader."

2026-11-27, router concept page rewrite: the per-file strict check over `packages/router/docs` printed 4 findings after the opener cut, all `TS2304` (`AdminPanel` twice in the Matching Order and Route Metadata blocks, `Feed` and `Chat` in the Scroll Behavior block of `packages/router/docs/concepts/routing.mdx`); declaring each name in its block plus the `@hellajs/router` and `@hellajs/core` imports printed `checked 8 docs, 92 blocks (0 findings)`. Those blocks still carry their own declarations and imports, and the 8 router docs still emit 92 checkable blocks. The `6 strict` baseline from `packages/headless/docs/api/toast.mdx` is gone: on 2026-12-13 the repo-wide `node ./scripts/doc-snippets.ts` printed `checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`. The strict tier is clean, so a strict finding after a cut is the cut's own, not foreign baseline noise.
