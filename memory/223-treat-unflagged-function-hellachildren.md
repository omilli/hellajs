---
title: Treat unflagged function HellaChildren as fragment carriers
description: "resolveNode invokes flagged TemplateBuildFn children to return their root directly, but wraps every unflagged function/signal child in a two-marker carrier DocumentFragment - so a bare signal ForEach item throws the single-element error."
tags: [dom, ForEach, resolveNode, TemplateBuildFn, fragments, reactive-regions]
confirmed: 2026-12-15
---
# Why

Planning DOM work from `isFunction(value)` or the `nodeType` of a resolved child without distinguishing flagged builds from reactive functions mispredicts behavior. `HellaChild` carries two distinct function shapes: compiled JSX build functions (`TemplateBuildFn`, flagged `isTemplate: true`) and unflagged functions (signals, reactive getters, and `isDynamic` render functions).

Inside `resolveNode(value, parent?, ns?)` (`packages/dom/lib/internal/render.ts`), the `isFunction(value)` branch splits them:

- `isTemplateBuild(value)` runs first: it invokes `value()` inside a build/insertion-ns frame, wires `value.componentScope`, and returns `root` directly (an `Element` for single-root `template()` builds; a `DocumentFragment` only for `fragment()` builds).
- Any unflagged function allocates a persistent marker pair of empty text nodes (`lead` and `anchor`) inside a detached `carrier` `DocumentFragment`, registers `runReactiveChild(lead, anchor, value, effectNode, undefined, ns)` on `effectNode = parent || anchor` (`anchor` when `parent` is omitted), and returns `carrier`. Even for a signal yielding a primitive string, `runReactiveChild` settles text into `lead.textContent`, so `carrier` remains a two-node `DocumentFragment` (`nodeType === Node.DOCUMENT_FRAGMENT_NODE`).

Consequence for `ForEach` (`packages/dom/lib/ForEach.ts`): `ForEach` enforces a single-root item contract by throwing `[dom] ForEach: use must return a single element` whenever `resolveNode` returns `Node.DOCUMENT_FRAGMENT_NODE` (across initial/mismatch fresh builds, keyed-reuse updates, and flagged-build hydrate adoption). A `use` callback returning a single-root JSX element (`TemplateBuildFn` resolving to an `Element`) or a plain primitive (resolving to one `Text` node) passes; returning a bare signal (`use={(s) => s}`), reactive getter (`() => ...`), JSX fragment (`<>...</>`), or `isDynamic` component resolves to a `DocumentFragment` and throws. Wrap reactive item values inside one carrying element (such as `<b>{item}</b>` or `<li>{row.label}</li>`). During count-matched hydrate adoption, non-`TemplateBuildFn` results skip `resolveNode` and pair positionally with `hctx.existingNodes[i]`, hitting the throw on any subsequent fresh build or count mismatch.

# Evidence

- `packages/dom/lib/types/nodes.d.ts` (`HellaChild`, `HellaPrimitive`): `HellaChild` includes both `TemplateBuildFn` and plain function values (`((...args: unknown[]) => T)`).
- `packages/dom/lib/runtime.ts` (`TemplateBuildFn`, `template`, `fragment`, `mark`, `component`): `mark` and `component` attach `isTemplate = true`; `template` clones a single `Element`, while `fragment` clones a `DocumentFragment`.
- `packages/dom/lib/internal/render.ts` (`resolveNode`, `runReactiveChild`): `isFunction(value)` branches on `isTemplateBuild(value)` first (returning `root` directly) and otherwise creates `lead` + `anchor` inside `carrier = document.createDocumentFragment()`, calls `registry.addEffect(effectNode, ...)` with `effectNode = parent || anchor`, and returns `carrier`.
- `packages/dom/lib/ForEach.ts` (`ForEach`): guards `nodeType === Node.DOCUMENT_FRAGMENT_NODE` with `throw new Error("[dom] ForEach: use must return a single element")` after `resolveNode` in the hydrate-adopt `isTemplateBuild` branch, initial/mismatch fresh-build loop, and update/keyed-reuse loop.
- `packages/dom/tests/foreach-keys.test.tsx` (plain primitive returns), `packages/dom/tests/foreach.test.tsx` (wrapped signal items), `packages/dom/tests/foreach-fragments.test.tsx`, `packages/dom/tests/hydrate-foreach.test.tsx`, and `packages/dom/docs/api/foreach.mdx`: tests cover plain primitive returns (`use={(item) => item.name}`, `use={(item) => item}`), wrapped signal items (`use={(item) => <b>{item}</b>}`), and fragment throws across mount, update, and hydrate; `foreach.mdx` documents one root per item with reactive values placed inside a wrapper element.
