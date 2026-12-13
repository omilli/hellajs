---
title: Keep registry compose regions plain arrays; place ternaries inside
description: "Write each // @hella:compose body as a single plain class array literal with conditional members inside ([cond ? a : b, cls]) — tailwind's wrapComposeWithCn swaps only the first '[' and last ']' into cn(...), and dropping the markers skips cn() merging."
tags: [ui, registry, applyStyleVariant, tailwind, compose, transform, bundle]
confirmed: 2026-12-12
---
# Why

In `packages/ui/lib/internal/transform.ts`, `applyStyleVariant` (used by both `addComponent` and `scripts/bundle/registry.ts`) emits each standalone `// @hella:compose` … `// @hella:end` region verbatim for `css`, and passes it through `wrapComposeWithCn` then `inlineComposeMembers` for `tailwind`. `wrapComposeWithCn` does a textual bracket replacement rather than expression parsing: it replaces the first `[` on the first non-empty line with `cn(` and the last `]` on the last non-empty line with `)`. Consequently:

- A bare identifier (`rootClass`) or multi-line top-level ternary (`cond\n  ? [a, cls]\n  : [b, cls]`) throws `[ui] applyStyleVariant: compose region must be a plain class array (no "[" found)` on `tailwind` (while `css` silently accepts it).
- A single-line top-level ternary of arrays (`cond ? [a, cls] : [b, cls]`) is not rejected by `applyStyleVariant`: it rewrites the first `[` and last `]` into broken syntax (`cond ? cn("…", cls] : ["…", cls)`), failing only downstream at JSX/TS compilation.
- Putting the conditional inside the array literal (`[cond ? a : b, cls]`, or precomputing a single string `const base = cond ? a : b` and composing `[base, cls]`) works in both styles: `inlineComposeMembers` substitutes style-module string constants in ternary operands as well as plain array members, producing `[cond ? a : b, cls]` for `css` and `cn(cond ? "…" : "…", cls)` for `tailwind`. Never nest a precomputed `string[]` inside `[rootClass]`: `HTMLAttributes["class"]` rejects nested arrays and `dom`'s `renderProp` joins arrays flat (`value.filter(Boolean).join(" ")`).
- Dropping `// @hella:compose` for a plain `class={cond ? [a, cls] : [b, cls]}` attribute does not leave the attribute untouched — tailwind's `inlineStringDecls`/`substituteLiterals` still inlines style-module string constants into outside code — but it bypasses `wrapComposeWithCn`, emitting a raw array instead of `cn(...)` and losing `tailwind-merge` conflict resolution for `cls`.

# Evidence

- `packages/ui/lib/internal/transform.ts`: `SECTION_REGEX`/`END_REGEX` (standalone `// @hella:compose` and `// @hella:end` lines), `applyStyleVariant` (`style === "css" ? block.body : inlineComposeMembers(wrapComposeWithCn(block.body), literals)`), `wrapComposeWithCn` (`indexOf("[")` / `lastIndexOf("]")` rewrite and throws), `inlineComposeMembers` (ternary-operand substitution), and `substituteLiterals` (outside-line string inlining).
- Callers: `packages/ui/lib/addComponent.ts` and `scripts/bundle/registry.ts` (`compileFile`).
- Registry precedents for ternaries inside compose arrays: `packages/ui/registry/sidebar/sidebar.tsx` (`[gap, variantIsInset ? gapInset : gapPlain]`, `[container, containerSides[side], variantIsInset ? containerInset : containerPlain, cls]`, `[menuAction, showOnHover ? menuActionHover : "", cls]`) and `packages/ui/registry/pagination/pagination.tsx` (`[linkBase, isActive ? linkVariants.outline : linkVariants.ghost, …]`).
- Unmarked conditional attribute emitting an unwrapped tailwind array: `packages/ui/registry/combobox/combobox.tsx` (`class={multiple ? [chips, cls] : [base, cls]}`) → `docs/src/ui-install/tailwind-jsx/combobox.tsx` (string literals substituted, no `cn(...)` wrapper).
- Flat array join: `packages/dom/lib/internal/utils.ts` (`renderProp` `Array.isArray(value)` branch).
- Unit tests: `packages/ui/tests/cli/apply-style-variant.test.ts` (missing `[` and missing `]` throws on tailwind) and `packages/ui/tests/cli/apply-style-variant-tailwind.test.ts` (empty compose region throw). Verified directly by invoking `applyStyleVariant` across all six shapes in `css` and `tailwind` via `node -e`.
