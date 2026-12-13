---
title: Breakpoint-stated cva compounds register their class un-wrapped
description: "A cva() compoundVariants entry that states a breakpoint (cols: { md: 'two' }) registers its class with NO media wrapper, because only the variant-selection path wraps breakpoint classes; the compound's styles therefore apply at every width once the selection names the breakpoint, and a doc or rule that says 'only from md up' is wrong."
tags: [css, cva, compoundVariants, responsive, media, compound, docs, accuracy]
confirmed: 2026-12-13
---
# Why

A `cva()` doc block annotated its breakpoint-stated compound `// Wide gap only from md up`. The claim is false: the compound's class lands on the element whenever the selection names the breakpoint, and its rule is emitted outside any `@media`, so the gap applies on a phone too. The behavior is pinned by the package's own test, so it is not a bug to patch in docs; the docs must describe it, and whether a bp-stated compound should inherit its breakpoint's media condition is a design question for the cva API, not an example edit.

# Evidence

`packages/css/lib/cva.ts`: the compound branch calls `registerRule(\`compound:${ci}\`, cssValue, compoundLabel(compound))` with no fourth argument, while `variantClass` passes `query` as the `mediaQuery` for breakpoint selections. `packages/css/tests/cva-responsive.test.ts` "emits the compound class when its breakpoint selection matches" asserts `.${compound}{font-weight:700}` after the closed `@media` block. Node probe 2026-12-01 against the built dist: `grid({ cols: { md: 'two' } })` returned `cols-two-fuccmoi cols-md-two-kpyuotb`; `cssText()` was `@media (min-width: 768px) { .cols-two-fuccmoi { grid-template-columns: 1fr 1fr; } }` followed by an un-wrapped `.cols-md-two-kpyuotb { gap: 2rem; }`. Re-run 2026-12-13 against the built dist: identical classes and `cssText()`. The docs carry the accurate description: `packages/css/docs/api/cva.mdx` (Compound Variants, breakpoint-compound example) annotates the compound `its class registers un-wrapped` and its result `cols-two sits under @media (min-width: 768px), the gap class does not`.
