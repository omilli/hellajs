---
title: Sweep units must diff the nuked part's compose regions against the root before deleting
description: "Before executing a registry part removal premised on 'the root already renders it', diff every class/compose region the part applies against the composed root's JSX — a missing style application is invisible to attribute-based tests and every guard, and deleting the part orphans the style or ships an unstyled root."
tags: [ui, registry, parts, sweep, compose, style-modules, premise-verification]
confirmed: 2026-12-13
---
# Why

A registry part can carry styling the composed root never applied, while every
test and guard stays green: `assertStructuralParity` strips `class` by design,
component tests commonly assert attributes (`data-slot`, `data-state`,
`aria-expanded`) or only the trailing user class rather than style-module
composition on every internal slot, and no guard cross-checks a canonical's
compose regions against its style modules. Deleting the part on the assumption
that the root already renders the region ships an unstyled root and orphans
dead exports in both `<name>-css.ts` and `<name>-tailwind.ts` — a green baseline
proves nothing when the gap was pre-existing.

# Evidence

- `packages/ui/registry/collapsible/collapsible.tsx`: originally delegated to
  `<CollapsibleContent>` (`d48d29b6`, 2026-09-24), then lost `[content]` on the
  root's `<Content>` when adopting the headless `collapsible()` factory
  (`a137862c`, 2026-10-31), while standalone `CollapsibleContent` kept
  `class={[content, cls]}` (`collapsible-css.ts` and `collapsible-tailwind.ts`
  export `content`, the grid-collapse style). Reading the part's JSX against
  the root before removing `CollapsibleTrigger`/`CollapsibleContent` caught the
  gap; `e69bd419` (2026-11-01) added `[content]` to the root's `<Content>`
  compose region (matching `packages/ui/registry/accordion/accordion.tsx`,
  which applies `[content]` on `<Content>` and `[contentInner]` on its inner
  `<div>`) and added `classTokens(content)` assertions to
  `packages/ui/tests/components/collapsible/collapsible.test.tsx`.
- Guard/test blind spots verified in source:
  - `scripts/dead-exports.ts` (`collectDeclFiles`) scans only
    `packages/*/lib/**/*.ts` and `plugins/*/src/**/*.{ts,mjs}` — never
    `packages/ui/registry/`.
  - `packages/ui/tests/cli/registry.test.ts` checks marker counts, lowerCamel
    style exports, empty-binding bridging, and
    `keptStringDecls(applyStyleVariant(..., "tailwind")) === []`; an unreferenced
    tailwind export still passes because `packages/ui/lib/internal/transform.ts`
    (`inlineStringDecls`) drops unreferenced string decls into `literals`
    without emitting them, and an unreferenced css export passes
    `scripts/bundle/registry.ts` (`compileRegistry` runs
    `tsc --emitDeclarationOnly --strict` without `--noUnusedLocals`;
    `tsconfig.base.json` sets `"noUnusedLocals": false`).
  - `packages/ui/tests/helpers/variants-core.tsx` (`assertStructuralParity`)
    ignores `class`, and multi-part tests such as
    `packages/ui/tests/components/dialog/dialog.test.tsx` assert `data-slot` /
    ARIA attributes and `classTokens(panel).at(-1)` without checking internal
    slot classes.
- Verification ritual for any registry part removal: run
  `rg -n '@hella:compose' -A 3 packages/ui/registry/<name>/<name>.tsx` (covers
  both `class={` and `*Class={` compose regions) over BOTH the part and the
  root before deleting, and confirm every export in `<name>-css.ts` and
  `<name>-tailwind.ts` that the part consumed still has a value-position
  consumer in the canonical.
