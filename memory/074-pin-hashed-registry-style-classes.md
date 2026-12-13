---
title: Pin hashed registry style classes from rendered class tokens, not compiled module exports
description: "Assert registry class pins off rendered class attributes (css: scope-prefix startsWith on classTokens tokens; tailwind: a signature utility toContain) — compiled dist canonicals never export style bindings, so module reads yield undefined."
tags: [ui, tests, registry, classTokens, style-modules, pinning, hashed-classes, dist]
confirmed: 2026-12-12
---
# Why

A test that pins a registry component's style class by importing the compiled canonical (`import * as Mod from "../../../dist/registry/<name>/<style>/<name>"` and reading `Mod.base`) fails with `TypeError: Cannot read properties of undefined (reading 'split')`: `parseStyleModule` strips `export ` prefixes from every style-module declaration (and rejects `export default` / `export { … }`), so the compile step splices `css` style declarations as non-exported module-locals (`const base = style("popover-trigger", { … })` in the emitted JS) and inlines `tailwind` string declarations directly into `cn(…)` (keeping only keyed maps like `variants` as non-exported module-locals). Compiled component modules export component functions (plus occasional headless re-exports like `toast` or `createForm`) — style bindings are never exported. Each such attempt burns a full red coverage cycle before the pin is rewritten against the rendered DOM.

The working pin shape (established convention, using `classTokens` from `packages/ui/tests/helpers/variants-core.tsx`): resolve the element, then for the css flavor assert a hashed scope-prefix token — `classTokens(el).some((token) => token.startsWith("<scope-name>"))` — and for the tailwind flavor assert one signature utility of the class list — `classTokens(el).toContain("<utility>")` — branching on `variant.style` inside one `test.each` over both flavors.

# Evidence

- Transform/compile source: `packages/ui/lib/internal/transform.ts` (`parseStyleModule` strips `export ` prefixes and rejects `export default` / `export { … }`; `applyStyleVariant` splices `css` declarations into `@hella:styles` as module-locals and inlines `tailwind` string declarations at `cn(…)` call sites); `scripts/bundle/registry.ts` (`compileFile`) runs `applyStyleVariant` before `transformRegistrySource`.
- Emitted artifacts: `packages/ui/dist/registry/popover/css/popover.js` declares `const base = style("popover-trigger", …)` with no `export`, and `packages/ui/dist/registry/popover/tailwind/popover.js` inlines the class string into `cn(…)`; exports in both are component functions (`PopoverHeader`, `PopoverTitle`, `PopoverDescription`, `Popover`) only. Across `packages/ui/dist/registry/*/{css,tailwind}/*.js`, no component module exports style bindings.
- Working convention: `packages/ui/tests/helpers/variants-core.tsx` (`classTokens`), `packages/ui/tests/components/popover/popover.test.ts` (`"$style carries the base class on the trigger and the content class on the open content"` — `classTokens(trigger).some((token) => token.startsWith("popover-trigger"))` / `expect(classTokens(trigger)).toContain("inline-flex")`), and `packages/ui/tests/components/bubble/bubble.test.ts` (`"$part $style carries the variant class for every style"` — `tokens.some((token) => token.startsWith("bubble-secondary"))` / `toContain("*:data-[slot=bubble-content]:bg-secondary")`).
- Passing gate (2026-12-12): `./node_modules/.bin/vp run coverage ui` exited 0 (85 test files / 1817 tests passed).
