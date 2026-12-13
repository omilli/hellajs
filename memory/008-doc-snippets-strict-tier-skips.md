---
title: doc-snippets strict tier skips any block importing node or other non-hellajs bare specifiers
description: "EXTERNAL_IMPORT_RE in scripts/snippets/emit.ts (applied by scripts/doc-snippets.ts) treats every bare specifier except `@hellajs/*` as external (node:http, node:stream, express, hono, vitest, vite-plus) and drops the whole block from the strict corpus."
tags: [doc-snippets, docs, verification, node, external-imports]
confirmed: 2026-12-12
---
# Why

A doc block that statically imports a node builtin is NOT typechecked by `vp run doc-snippets`'s strict tier — it is skipped exactly like an express/hono example. Plans or reviews claiming "the strict tier typechecks the rewritten node:http examples" are wrong: the diagnostics disappear because the blocks left the corpus, not because they pass. Rewrite decisions should still prefer node builtins (zero npm dependency, correct for readers, `guides/docs.md` §Import Style mandates showing real imports), but verification credit must not claim strict-tier coverage for them.

# Evidence

Source: `EXTERNAL_IMPORT_RE = /^import\s[^"']*from\s+["'](?!@hellajs\/)[^"']+["']/` in `scripts/snippets/emit.ts`, imported by `scripts/doc-snippets.ts` and applied in `extractCheckableBlocks` with `if (imports.some((statement) => EXTERNAL_IMPORT_RE.test(statement))) return false;`, documented in `scripts/doc-snippets.ts`'s header comment ("Blocks importing externals: static imports of bare specifiers other than `@hellajs/*`"). Verified against the strict corpus (`packages/ssr/docs/patterns/ssr.mdx`, `packages/ssr/docs/api/ssr.mdx`, `packages/ssr/docs/api/doc.mdx`, `packages/router/docs/api/resetrouter.mdx`, `docs/src/pages/learn/patterns/testing.mdx`, which contain `node:http`, `node:stream`, `express`, `hono`, `vitest`, and `vite-plus` imports): after running `node ./scripts/doc-snippets.ts` (`vp run doc-snippets`), `rg --no-ignore 'createServer|Readable\.from|vitest|vite-plus|express|hono' .doc-snippets/run-*/strict/` exits 1 with zero matches, and the emitted `packages_ssr_docs_patterns_ssr_mdx.tsx` omits the `node:http`, `express`, and `hono` blocks entirely.
