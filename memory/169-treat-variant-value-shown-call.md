---
title: Treat a variant value the shown call never resolves as an omittable part for the 30-line block rule
description: "When dispositioning a code block over 30 lines against the 30-line rule, 'every line is load-bearing' is false whenever a variant value, breakpoint, or compound is never resolved by the block's own shown call; that value is the omittable part the //... marker remedy targets, so apply the marker there instead of justifying the length."
tags: [docs, sweep, code-block-length, cva, markers, disposition, critique]
confirmed: 2026-12-01
---
# Why

The code-example sweep's C3 lens (block exceeds 30 lines without `//...` markers at parts a reader may skip) invites a 'formatting-rule floor' justification: under the enforced object-break rule every value costs three lines, so a two-variant recipe cannot fit. That argument only holds when the shown call resolves every value. A recipe whose call is `{ tone: 'danger' }` with `defaultVariants.size: 'sm'` never resolves `size.lg` or `tone.primary`; those are exactly the parts a reader may skip, and the guide's remedy (a `//...` marker) applies to them. Justifying such a block as a floor defers the same finding to the audit pass, where it costs a redo; a sweep with several over-30 blocks should run this test at Task 1.

# Evidence

2026-12-01 css docs sweep, audit-docs redo: `concepts/styling.mdx` Variant Recipes (32 lines) carried unselected `size.lg` and `tone.primary`; two markers brought it to 28. `patterns/styling.mdx` Variant Recipes (41 lines) got a marker on `tone.primary` (40; `size.sm` stays because the default resolves it). `api/cva.mdx` breakpoint-compound (37 lines after its result call) got a marker on `cols.one` (35). `vp run doc-snippets` stayed `0 strict` after each. Blocks whose every value the call resolves (`api/cva.mdx` Compound Variants, 32 lines; `concepts/styling.mdx` Compound Variants, 33) have no omittable part and remain justified.
