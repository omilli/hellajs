---
title: Keep css()/style() comma-group keys leaf-only; prefix non-descendant parts with &
description: "In @hellajs/css, composeNestedSelector() splits nested child keys on top-level commas (so descendant groups like '.a, .b' scope per part without &) but never distributes commas in the parent selector; keep comma-group keys leaf-only and prefix every non-descendant part (pseudo-states, compounds) with &."
tags: [css, css-in-js, nested-selectors, comma-groups, scoping, hover]
confirmed: 2026-12-15
---

# Why

`composeNestedSelector(key, selector)` in `packages/css/lib/internal/emit.ts` splits the nested `key` on top-level commas (ignoring commas inside `()`, `[]`, and quoted strings) and composes each part against the active parent `selector`: a part containing `&` replaces every `&` with `selector`; a part without `&` becomes a descendant (`${selector} ${part.trim()}`) when a parent is in scope, or stays raw at top level.

Because `key` splits per part, bare descendant comma groups need no `&` repetition: `".code-copy, .code-toggle"` under `".view-code"` compiles to `.view-code .code-copy,.view-code .code-toggle` (and `"h1, h2"` inside `style()` compiles to `.{cls} h1,.{cls} h2`).

Two silent mis-compilations still happen because the parent `selector` is never split and any part without `&` is treated as a descendant:

1. **Nested keys under a comma-group parent never distribute the parent comma.** Under a parent whose composed selector is `.view-code .code-copy,.view-code .code-toggle`, a nested `"&:hover"` does literal `part.replace(/&/g, selector)` → `.view-code .code-copy,.view-code .code-toggle:hover`: `:hover` attaches only to the last part while every earlier part gets the declarations unconditionally. A nested bare descendant such as `"svg"` does literal `${selector} ${part.trim()}` → `.view-code .code-copy,.view-code .code-toggle svg`, applying the declarations directly to every earlier part instead of scoping to `svg`.
2. **Omitting `&` on a pseudo-state or compound compiles as a descendant selector.** A bare `":hover"` under `".code-toggle"` compiles to `.code-toggle :hover` (matches hovered children, never `.code-toggle`). In a comma group, `"&:hover, :focus-within"` under `".toolbar"` compiles to `.toolbar:hover,.toolbar :focus-within` — the second part lacks `&` and becomes a descendant.

Correct shapes:

- Shared declarations across elements: leaf-only bare comma group `".code-copy, .code-toggle": { ... }` (no `&` repetition for descendants, no nested selector keys inside it).
- State and child keys (`"&:hover"`, `"&.is-open"`, `"& svg"`, `".child"`): nested inside single-selector per-element rules, or as single-selector parent-state blocks like `"&.is-open": { ".child": { ... } }`.
- Non-descendant comma groups (pseudo-classes, pseudo-elements, compounds): `&` on every non-descendant part (`"&:hover, &:focus-within"`).

# Evidence

- Source: `packages/css/lib/internal/emit.ts` (`composeNestedSelector` and `process`), `packages/css/docs/api/css.mdx` (`Comma Groups Compose Per Part`), and `docs/src/components/CodeExample.astro` (leaf-only `".code-copy, .code-toggle"` plus per-element `".code-copy"` / `".code-toggle"` rules for `"&:hover"`).
- Tests: `packages/css/tests/css.test.ts` ("nested comma group composes per part under the parent"), `packages/css/tests/style.test.ts` ("comma group composes against the class at every part", "mixed comma group substitutes & and composes bare parts as descendants"), and `packages/css/tests/ssr.test.ts` ("comma groups compose per part and parenthesized commas never split in cssText()").
- Live `node --input-type=module` probe against `packages/css/dist/index.js` (`css()` + `cssText()`, 2026-12-13):
  - `".view-code": { ".code-copy, .code-toggle": { color: "var(--fg)" } }` → `.view-code .code-copy,.view-code .code-toggle { color: var(--fg); }`
  - Adding nested `"&:hover": { color: "var(--primary)" }` under that comma group → `.view-code .code-copy,.view-code .code-toggle:hover { color: var(--primary); }`
  - Adding nested `"svg": { width: "1rem" }` under that comma group → `.view-code .code-copy,.view-code .code-toggle svg { width: 1rem; }`
  - `".code-toggle": { ":hover": { color: "var(--primary)" } }` → `.code-toggle :hover { color: var(--primary); }`
  - `".toolbar": { "&:hover, :focus-within": { outline: "1px solid" } }` → `.toolbar:hover,.toolbar :focus-within { outline: 1px solid; }` vs `"&:hover, &:focus-within"` → `.toolbar:hover, .toolbar:focus-within { outline: 1px solid; }`
