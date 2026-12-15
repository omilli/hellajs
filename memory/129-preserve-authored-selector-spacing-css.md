---
title: Preserve authored selector spacing in css() emission, reset.test.ts pins the preflight byte-exact
description: Never canonicalize whitespace in process()'s composed selectors — the preflight exact-text suite asserts authored `", "` spacing, so normalize-and-rejoin breaks it.
tags: [css, emission, spacing, reset, preflight, process, selectors]
confirmed: 2026-12-15
---

# Why

`packages/css/tests/reset.test.ts` ("emits the preflight as 36 top-level rules with exact
text") asserts the
server `cssText()` of `css(reset)` as 36 top-level rules with three pinned
byte-exact (`rules[0]` the universal block, `rules[5]` the `a` block, `rules[24]`
the `@supports` block), including authored `", "` spacing in
top-level group keys like `"*, ::after, ::before, ::backdrop, ::file-selector-button"`
(`packages/css/lib/reset.ts`). Any emission change that trims parts or normalizes the
comma join (bare `,`) rewrites that text and fails the suite even though the CSS
matches identically. `process()` in `packages/css/lib/internal/emit.ts` therefore composes
nested selector parts from their raw slices: `&`-substituted and verbatim parts keep
the spacing around each comma; only a descendant-composed part trims (the parent
prefix supplies its own boundary).

# Evidence

`composeNestedSelector` in `packages/css/lib/internal/emit.ts` keeps raw slices for `&`-substituted
and top-level (no-parent) parts and trims only descendant-composed parts before
`composed.join(",")`. `packages/css/tests/reset.test.ts` ("emits the preflight as 36 top-level rules with exact text")
pins the authored `", "` spacing of `packages/css/lib/reset.ts`'s leading selector block,
and `packages/css/tests/ssr.test.ts` pins both preserved `", "` on `&`-substituted parts
("commas inside quoted attribute values never split in cssText()") and trimmed bare `","`
on descendant parts ("comma groups compose per part and parenthesized commas never split
in cssText()"). A bare-`,` canonicalizing variant failed `node ./scripts/coverage.ts css`
on reset.test.ts's leading-block assert (then titled "emits the exact preflight text";
281 passed, 1 failed; 2026-11-10); `vp run coverage css` passes 294/294 across 25 test
files (2026-12-15).
