---
title: "Registry JSX compiles spreads first and explicit handlers last, so internal on: handlers override spread handlers"
description: "The hellajs-compiler dom target emits explicit non-handler props and {...spread} attributes before explicit on: handlers — and dom's single-slot handler map keeps the last registration — so an element's explicit on:click wins over a user's spread on:click, while spread attrs override folded and earlier explicit props."
tags: [dom, jsx, compiler, events, registry, headless, props]
confirmed: 2026-12-15
---
# Why

Two compile/ordering facts decide whether a caller spread or an element's explicit attribute owns a prop or event:

1. `plugins/compiler`'s `target: "dom"` pipeline buckets element attributes in `processAttributes` (`props` holds non-prefixed attrs and `{...spread}`s in JSX source order; `on`, `e`, `hooks`, and `error` collect prefixed attrs separately) and emits them in `walkNode` in bucket order: foldable literal props bake into the `_hellaTemplate` HTML string, then `attrs.props` emits non-foldable explicit props via `_hellaProp` and spreads via `Object.keys(attrs).forEach(k => _hellaProp(...))`, and finally `attrs.on` emits explicit `on:*` handlers via `_hellaOn` last — regardless of whether `on:*` was authored before or after `{...attrs}` in JSX.
2. `dom`'s `on()` delegates to `setNodeHandler`, which writes `(state.handlers ?? (state.handlers = {}))[type] = handler` — one slot per event type, last registration wins — and `prop()` (`_hellaProp`) routes `on:*` keys into `on()`.

Consequences: an explicit `on:*` handler on an intrinsic element beats a same-event handler arriving through `{...attrs}` (e.g., `select`'s `Item` `on:click` and `Trigger` `on:keydown` in `packages/headless/lib/select.tsx`, or `MenuRows.CheckboxItem` / `RadioItem` in `packages/headless/lib/menu.tsx`). Chaining a user handler alongside an internal handler requires destructuring it from props (e.g., `"on:click": userClick`) and invoking `userClick?.call(this, e)` inside the explicit handler (the pattern in `packages/headless/lib/popover.tsx` `Trigger`, `packages/headless/lib/select.tsx` `Trigger`, and `packages/ui/registry/alert-dialog/alert-dialog.tsx` `AlertDialogAction`), because a spread-routed handler is overwritten by the later `_hellaOn` call. Conversely, folded literal props and explicit non-handler props placed before `{...attrs}` lose to spread attrs, which is how user `data-slot`/`placeholder`/`id`/`aria-*` forwarding onto inner elements works.

# Evidence

- Compiler bucket and emission order: `plugins/compiler/src/processors/attributes.mjs` `processAttributes` and `plugins/compiler/src/builders/imperative.mjs` `walkNode`.
- Single-slot handler map and `on:` routing: `packages/dom/lib/internal/events.ts` `setNodeHandler` (`packages/dom/dist/internal/events.js`) and `packages/dom/lib/runtime.ts` `prop` / `on` (`packages/dom/dist/runtime.js`); last-write-wins runtime contract tested in `packages/dom/tests/runtime-prop-spread.test.tsx` (`prop routes a spread on:click emitted after an explicit on(): the spread wins`).
- Compiled emission order (`Object.keys(attrs).forEach(...)` before `_hellaOn`): `packages/headless/dist/select.js` (`Trigger` and `Item`), `packages/headless/dist/popover.js` (`Trigger`), and `packages/ui/dist/registry/alert-dialog/css/alert-dialog.js` (`AlertDialogAction` / `AlertDialogCancel`).
