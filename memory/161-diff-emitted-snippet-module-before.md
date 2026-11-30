---
title: Diff the emitted snippet module before bisecting doc-snippets grammar errors
description: "A doc-snippets grammar error (TS1002 Unterminated string literal, TS17008, TS1005) whose column sits at the end of a line just edited is a typo in the doc block itself; the emitted module under .doc-snippets/run-*/strict/ carries that line verbatim inside the __doc() wrapper, so cmp or od -c it against the intended line before suspecting the emitter or the TypeScript 7 native parser."
tags: [doc-snippets, verification, emitter, grammar, diagnostics, jsx, typo, sweep]
confirmed: 2026-11-27
---
# Why

The strict tier reports diagnostics against the emitted module, not the doc, and the emitter copies each block's lines byte for byte (only imports are merged and defensive `;` appended after `/>` or `</tag>` closers). A dropped `)` in a JSX child such as `{raw('<h1>Hi</h1>')}` therefore surfaces as `TS1002: Unterminated string literal` with the column at the line's end, which reads like a scanner or chunking bug in the TypeScript 7 native engine. Bisecting the toolchain (isolated tsc runs, tsconfig diffs, file renames, byte-offset theories) burns a dozen round-trips and finds nothing, because the parser is deterministic by content. The fastest check is one command: print the emitted line (`sed -n 'Np'` plus `od -c`) or `cmp` the emitted block against the doc block; the missing character is visible immediately.

# Evidence

2026-11-27, ssr docs sweep: `vp run doc-snippets` and a scratch per-file checker both reported `packages_ssr_docs_concepts_ssr_mdx.tsx(28,97) TS1002: Unterminated string literal` plus TS17008 and TS1005 cascades. `cmp` of the emitted line against a retyped copy reported `differ: byte 207, line 9`; `od -c` showed `{ r a w ( ' < h 1 > H i < / h 1 > ' } < / m a i n > )` with no `)` after the string. The doc line read `{raw('<h1>Hi</h1>}</main>`; restoring the `)` took the per-file check to `checked 5 docs, 36 blocks (0 findings)` and the repo-wide run back to its 6 foreign diagnostics. Emitted module layout: `import` lines merged at the top, then `export async function __doc() {` with one `// AUDITSRC <doc>:<line> block <n>` breadcrumb per block.
