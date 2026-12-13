---
title: Treat a variant value the shown call never resolves as an omittable part for the 30-line block rule
description: "When dispositioning a code block over 30 lines against guides/docs.md §Code Block Length, 'every line is load-bearing' is false whenever a variant value, breakpoint, or compound is neither resolved by the block's shown call nor referenced by defaultVariants/compoundVariants; apply a //... marker there instead of justifying the length."
tags: [docs, code-block-length, cva, markers, disposition, audit-docs]
confirmed: 2026-12-13
---
# Why

Reviewing blocks against `guides/docs.md` §Code Block Length (5-30 lines; use `//...` context markers to omit irrelevant parts when a concept genuinely requires more) invites a 'formatting-rule floor' justification: under `guides/docs.md` §Example Code Style (the object-literal break plus the `packages/css/docs` styling-object full break, including single-property objects, enforced by `vp run lint:structure`), every variant value costs three lines, so a multi-variant recipe easily exceeds 30 lines. That argument only holds when every declared entry is needed by the block - either resolved by the shown call or statically referenced by `defaultVariants` / `compoundVariants` (typed against `keyof V[K]` in `packages/css/lib/types.d.ts`). A recipe whose call is `{ tone: 'danger' }` with `defaultVariants.size: 'sm'` never resolves or references `size.lg` or `tone.primary`; those are the exact irrelevant parts `//...` targets. Justifying such a block as a formatting floor defers the finding to `audit-docs`, where it costs a redo.

# Evidence

- `guides/docs.md` §Code Block Length and §Verification Checklist (`Blocks 5–30 lines; //… context markers for longer`), paired with §Example Code Style (object-literal break and `packages/css/docs` styling-object full break).
- `packages/css/docs/concepts/styling.mdx` (`## Variant Recipes`, 28 lines): `//...` omits unselected `size.lg` and `tone.primary`, bringing the block under 30 lines while keeping `size.sm` (resolved via `defaultVariants`) and `tone.danger` (selected by the call).
- `packages/css/docs/patterns/styling.mdx` (`### Variant Recipes`, 40 lines): `//...` omits unselected `tone.primary`; `size.sm` stays because `defaultVariants: { size: 'sm' }` statically references it against `CVAConfig['defaultVariants']` in `packages/css/lib/types.d.ts` (even though the shown call passes `size: 'lg'`).
- `packages/css/docs/api/cva.mdx` (`### Responsive Variants` breakpoint-compound block, 35 lines): `//...` omits unselected `cols.one`.
- Blocks whose every declared value is resolved by the shown call - `packages/css/docs/api/cva.mdx` (`### Compound Variants`, 32 lines) and `packages/css/docs/concepts/styling.mdx` (`## Compound Variants`, 33 lines) - carry no omittable part and remain justified without markers.
- Verified with `vp run doc-snippets` (`checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`) and `vp run lint:structure` (`308 mdx files, 8 checks`).
