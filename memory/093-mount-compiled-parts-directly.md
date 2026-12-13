---
title: Mount compiled registry parts directly in test render helpers; never wrap in a div
description: A compiled registry part returns a mark()ed template build — mount() it as the mount root so container.firstElementChild is the part itself; wrapping it in `<div>{rendered}</div>` makes the wrapper the firstElementChild and every data-slot/handler assertion reads the wrong node.
tags: [ui, registry, testing, mount, template-build, isTemplate, renderPart]
confirmed: 2026-12-13
---
# Why

Compiled registry parts (and element/fragment-returning headless factory parts) compile
to `mark()`-ed build functions. `mark()` itself sets `build.isTemplate = true` (and
optional `props`), so even a raw compiled export invoked directly without `component()`
is recognized by `isTemplateBuild()`. A test helper that passes that result straight to
`mount(rendered, container)` puts the built element at `container.firstElementChild`; a
helper that wraps it (`<div>{rendered}</div>`) mounts the part inside the wrapper via
`child()`'s `isTemplateBuild` arm, making the wrapper div `container.firstElementChild`
— `data-slot` reads `null` and clicks dispatched on the returned node never reach the
part's handler.

The `"isTemplate" in rendered ? rendered : <div>{rendered}</div>` ternary in shared ui
test helpers (`renderVariant` in `variants-core.tsx`, `mountToaster` in
`sonner.test.tsx`) keeps the direct-mount branch as the LIVE path for every compiled
template-build component/part; the `<div>` branch exists only for `isDynamic`
meta-component roots (e.g. `Portal`/`ForEach` roots like `Toaster`), which `mount()`
rejects directly. Standalone part helpers (`renderPart` in `alert-dialog`, `dialog`,
`drawer`, `sheet`, `sidebar`) call `mount(rendered as never, container)` directly.
Deleting the `"isTemplate"` branch or wrapping part helpers unconditionally in a `<div>`
breaks `container.firstElementChild`-based part suites while portaled root suites (which
query `document.body`) stay green.

# Evidence

- `packages/dom/lib/runtime.ts` — `mark()` sets `build.isTemplate = true`; `component()`
  passes `isDynamic` render fns through unmarked and flags plain function results
  `build.isTemplate = true` with chained `componentScope`; `child()`'s `isTemplateBuild`
  arm appends the resolved part inside the parent element.
- `packages/dom/lib/mount.ts`, `packages/dom/lib/internal/utils.ts`,
  `packages/dom/lib/internal/render.ts` — `mount()` gates on `isTemplateBuild()` and
  calls `container.replaceChildren(resolveNode(resolvedNode, container))`.
- `packages/ui/dist/registry/alert-dialog/css/alert-dialog.js` and
  `packages/ui/dist/registry/dialog/css/dialog.js` — compiled part exports
  (`AlertDialogHeader`..`AlertDialogCancel`, `DialogHeader`..`DialogDescription`) return
  `_hellaMark(...)`; `packages/headless/dist/dialog.js` factory parts do the same, while
  `packages/headless/dist/toast.js` (`Toaster`) returns `Portal(...)` (`isDynamic: true`).
- `packages/ui/tests/helpers/variants-core.tsx` (`renderVariant`) and
  `packages/ui/tests/components/sonner/sonner.test.tsx` (`mountToaster`) retain
  `mount("isTemplate" in rendered ? rendered : <div>{rendered}</div>, container)`;
  `packages/ui/tests/components/{alert-dialog,dialog,drawer,sheet,sidebar}/*.test.tsx`
  (`renderPart`) call `mount(rendered as never, container)` directly
  (`alert-dialog.test.tsx` asserts `data-slot` and `action.dispatchEvent(new Event("click"))`
  on the returned `container.firstElementChild`).
