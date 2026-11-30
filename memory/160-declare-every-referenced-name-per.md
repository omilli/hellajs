---
title: Declare every referenced name per doc block after a smallest-first cut
description: "doc-snippets' strict tier concatenates a doc's same-language blocks into one module with later blocks nested in earlier scope, so a big opener block silently supplies component names to every continuation block below it; cutting that opener to the smallest complete example (the sweep's first move) leaves those blocks with TS2304 Cannot find name, and the fix is to declare the names in each block that uses them, not to restore the opener."
tags: [doc-snippets, docs, sweep, strict-tier, TS2304, blocks, self-contained, smallest-first]
confirmed: 2026-11-27
---

# Why

A concept page's opener often declares every component the page will use (`const AdminPanel = ...`, `const Feed = ...`), and the later sections write only their `router({ ... })` call. `vp run doc-snippets` emits all same-language blocks of one doc into one module, nesting each block inside the previous block's scope, so those later blocks typecheck against the opener's declarations. The plain-language sweep cuts the opener to one signal, one route, one handler, and the strict tier then reports `TS2304: Cannot find name 'AdminPanel'` in blocks whose code did not change. Reverting the cut defeats the sweep; the correct fix is to make each block that uses a component declare it (with its imports), which is also what the guide asks for the reader (each block self-contained). Budget the extra lines: a concept page recovers most of the prose it cut as block setup.

# Evidence

2026-11-27, router concept page rewrite: the per-file strict check over `packages/router/docs` printed 4 findings after the opener cut, all `TS2304` (`AdminPanel` twice in the Matching Order and Route Metadata blocks, `Feed` and `Chat` in the Scroll Behavior block of `packages/router/docs/concepts/routing.mdx`); declaring each name in its block plus the `@hellajs/router` and `@hellajs/core` imports printed `checked 8 docs, 92 blocks (0 findings)`. The repo-wide run stayed at its baseline `6 strict` (the foreign frozen-fence diagnostics in `packages/headless/docs/api/toast.mdx`).
