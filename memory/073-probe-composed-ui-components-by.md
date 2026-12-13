---
title: "Probe composed ui components by their stamped data-slots: composed-rendered parts override, factory-rendered children keep headless slots"
description: "When probing composed registry components, target `data-slot` per element provenance: parts the composed component renders itself carry the overridden `<pkg>-*` slot, children the headless factory renders internally keep the bare `menu-*` (etc.) slot."
tags: [ui, registry, headless, data-slot, playwright, probe, selectors]
confirmed: 2026-12-12
---
# Why

Playwright probes against composed registry components time out (30s locator waits) when they assume one slot namespace. A composed component passes `data-slot="<pkg>-..."` as an attr into the headless factory part, and the attr spread overrides the factory's own `data-slot="menu-..."` on that element — but children the factory renders internally never see the override. Guessing the wrong namespace per element is the failure: same component, two slot families on one subtree.

# Evidence

Verified against current source, tests, and docs (`docs/src/components/ui/dropdown-menu.tsx`, canonical `packages/ui/registry/dropdown-menu/dropdown-menu.tsx`, `docs/src/demos/dropdown-menu-demo.tsx`, `packages/headless/lib/menu.tsx`):

- Spread override mechanism: `plugins/compiler/src/builders/imperative.mjs` folds static `data-slot="menu-..."` into template HTML and emits runtime `prop(el, k, attrs[k])` (`packages/dom/lib/runtime.ts`) for trailing `{...attrs}`, so the composed wrapper's `data-slot` overwrites the factory slot on the receiving element only.
- `DropdownMenuCheckboxItem` passes `data-slot="dropdown-menu-checkbox-item"` into `MenuRows.CheckboxItem`, overriding `menu-checkbox-item`, while the factory's internal `<span data-slot="menu-indicator">` and `checkIcon("menu-check-icon")` keep `menu-*`.
- `DropdownMenuRadioGroup` passes `data-slot="dropdown-menu-radio-group"` into `MenuRows.RadioGroup`; when driven via `items` (as in `DropdownMenuDemo`), `MenuRows.RadioGroup` renders internal `RadioItem` nodes via `ForEach` with `data-slot="menu-radio-item"` (plus `menu-indicator` and `menu-radio-icon`). Only explicitly composed `<DropdownMenuRadioItem>` children pass `data-slot="dropdown-menu-radio-item"` to override the row root.
- `DropdownMenuItem` overrides `menu-item` to `dropdown-menu-item`, while its `shortcut` prop renders an internal `MenuRows.Shortcut` with `data-slot="menu-shortcut"` (asserted in `packages/ui/tests/components/dropdown-menu/dropdown-menu-items.test.ts` and documented in `packages/ui/docs/concepts/dropdown-menu.mdx`).
- `DropdownMenuSub` renders `menuSub()`'s `sub.Trigger` / `sub.Content` with `data-slot="dropdown-menu-sub-trigger"` / `data-slot="dropdown-menu-sub-content"`, overriding `menu-sub-trigger` / `menu-sub-content` (`makeSubComponents`, asserted in `packages/ui/tests/components/dropdown-menu/dropdown-menu-submenus.test.ts`), while internal `chevronRightIcon("menu-chevron")` keeps `menu-chevron`.
- `packages/ui/tests/components/dropdown-menu/dropdown-menu.test.ts` verifies every named composed part overrides its root `data-slot` to `dropdown-menu-*`; `context-menu` and `menubar` follow the same split (`context-menu-*` / `menubar-*` roots vs factory-rendered `menu-shortcut` / `menu-anchor`).
- Live Playwright probes on 2026-10-30 against the docs site dropdown-menu page matched: `[data-slot='menu-checkbox-item']` and `[data-slot='dropdown-menu-radio-item']` locators both timed out, while the provenance-correct selectors resolved immediately.
