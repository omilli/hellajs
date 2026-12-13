---
title: doc-snippets strict tier skips any block containing the ❌ mark
description: "A fenced doc block whose text contains ❌ anywhere (bad-pattern marks, even mixed with ✅ lines in the same block) is dropped wholesale from `vp run doc-snippets`' strict corpus, so its code is never typechecked."
tags: [doc-snippets, docs, verification, bad-pattern-examples]
confirmed: 2026-12-13
---
# Why

Docs authors who assume ❌-marked blocks are typechecked will either work around intentionally ill-typed bad-pattern idioms (e.g. `router(null)` in an input-validation bad/good pair) or claim strict-tier coverage for code the tier never saw — including any ✅ half that shares the same fence. The diagnostics disappear because the block left the corpus, not because it passes; a typo inside an intentionally-wrong example or a mixed ❌/✅ fence is invisible to the gate. Same `extractCheckableBlocks` skip family as exercise blanks (`/**/`), signature-only blocks, and external-import blocks (`EXTERNAL_IMPORT_RE`).

# Evidence

Source (2026-12-13): `scripts/doc-snippets.ts` header ("Skips (a skipped block is not checked — marking, not fixing): Blocks containing the ❌ mark (intentional bad-practice examples).") and `extractCheckableBlocks` (`if (block.text.includes("❌") || block.text.includes("/**/")) return false;`), which feeds `checkTier("strict", ...)` and `checkTier("tutorial", ...)`. Empirical (`node ./scripts/doc-snippets.ts` → `checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`): `rg 'router\(null\)|routes\["/admin"\]'` over `.doc-snippets/run-*/strict/packages_router_docs_api_router_mdx.ts` returns nothing even though `packages/router/docs/api/router.mdx`'s Input Validation and Route Map Identity blocks each combine ❌ and ✅ halves in one fence; the emitted module carries 21 `AUDITSRC` blocks out of 26 `typescript` fences (1 signature-only API block + 4 ❌-containing blocks skipped).
