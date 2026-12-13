---
title: tutorial-tier duplicate-declaration findings are the byte-parity floor
description: "doc-snippets' tutorial tier structurally reports TS2451/TS2323/TS2393 (and TS2448/TS2454 cascades between the duplicates) for every multi-file tutorial whose Complete Code byte-mirrors src files: not reorderable defects, never chase them."
tags: [doc-snippets, tutorials, examples, complete-code, verification]
confirmed: 2026-12-13
---
# Why

`scripts/doc-structure/check-tutorial-parity.ts` (`checkTutorialParity`, check 2 of `scripts/doc-structure.ts` via `scripts/doc-structure/index.ts`) requires every `### \`src/...\`` block under a tutorial's `## Complete Code` to byte-match the real `src/` file (single-file apps fall back to the section's lone fence), while `scripts/snippets/emit.ts` (`emitModules`) hoists every block matching `/^(declare|export) /m` — both teaching blocks and Complete Code blocks — to module scope in one emitted module per tutorial. (`scripts/doc-snippets.ts` `extractCheckableBlocks` skips blocks importing relative or non-`@hellajs/*` specifiers via `EXTERNAL_IMPORT_RE`, and `.js` blocks emit to a sibling `.js` file under `checkJs: false`.) Every `@hellajs/*`-only export-bearing file in a multi-file tutorial therefore appears twice at module scope, so tsc reports `TS2451` on every top-level `const`/`let` in those hoisted blocks (exported or module-private), `TS2323`/`TS2393` on every `export default function` site, and `TS2448`/`TS2454` cascades on eager references in the teaching block that precede the redeclared Complete Code binding. None of this is fixable by reordering blocks or adding skip markers: the duplicates ARE the byte-parity contract.

Single-file tutorials emit no hoisted exports (all blocks nest inside `export async function __doc()` via `{ }`): `counter` (0) and `theme-switcher` (0, module-scope state) are clean, whereas `todo` (34) reports `TS2304`/`TS2552` plus `TS18046`/`TS7006` callback-param cascades because its state and helpers live inside `TodoApp`'s function closure so incremental partial-snippet teaching blocks cannot resolve them (`todo`'s Complete Code block itself has 0 findings). Also watch for `TS1xxx` parse errors: `scripts/snippets/tsc.ts` (`typecheckDir`) quarantines grammar-error files because TS skips semantic checks on files with parse errors, so an abrupt drop in a tutorial's finding count can mask a syntax error rather than a fix.

Per-example floors measured 2026-12-13 (`node ./scripts/doc-snippets.ts` on 140 docs, 888 blocks: `0 strict, 108 tutorial findings`): `counter` 0, `theme-switcher` 0, `astro-islands` 16, `blog` 32, `ssr-islands` 2, `ssr-routing` 16, `ssr-streaming` 8, `todo` 34; TS-class histogram: `TS2451` 50, `TS2304` 17, `TS18046` 9, `TS2323` 6, `TS2393` 6, `TS2448` 6, `TS2454` 6, `TS2552` 6, `TS7006` 2. Treat per-file counts as a snapshot that moves with example-code or teaching-block edits, and compare the TS-class histogram — not the raw total — when judging a docs-only change.

# Evidence

Verified against `scripts/doc-structure/check-tutorial-parity.ts` (`checkTutorialParity`), `scripts/snippets/emit.ts` (`emitModules`), `scripts/doc-snippets.ts` (`extractCheckableBlocks`), `scripts/snippets/tsc.ts` (`typecheckDir`), `node ./scripts/doc-structure.ts` (`Docs structure clean (308 mdx files, 8 checks)`), and `node ./scripts/doc-snippets.ts` (`checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`):

- `astro-islands` (16): 3 components (`Counter`, `MouseTracker`, `NameSync`) × 2 hoisted copies = 6 `export default function` sites (6 `TS2323`, 6 `TS2393`) plus 2 `export const` styles × 2 (4 `TS2451`).
- `blog` (32): 3 `@hellajs/*`-only files (`state.ts`, `theme.ts`, `BackLink.tsx`) × 2 hoisted copies = 10 top-level `const` bindings × 2 (20 `TS2451`) plus 6 eager uses in the first copy preceding their redeclarations (`appStore.postId`, 2× `appStore.userId`, 3× `theme.color.*`: 6 `TS2448`, 6 `TS2454`).
- `ssr-islands` (2): `app.tsx` (`export const App` × 2 = 2 `TS2451`); `client.tsx` has no exports (0).
- `ssr-routing` (16): `app.tsx` (8 top-level `const` bindings × 2 = 16 `TS2451`); `theme.js` emits to `.js` with `checkJs: false` (0).
- `ssr-streaming` (8): `theme.ts` (4 `export const` styles × 2 = 8 `TS2451`).
- `todo` (34): 17 `TS2304`, 9 `TS18046`, 6 `TS2552`, 2 `TS7006` in incremental teaching blocks referencing closure-local bindings inside `TodoApp`; Complete Code block has 0 diagnostics.
- `counter` (0), `theme-switcher` (0).
