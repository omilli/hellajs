---
title: "happy-dom: customElements.upgrade is a no-op — template clones upgrade manually at create time"
description: In happy-dom, customElements.upgrade does nothing ("Not implemented yet"), so dom template create fns re-create defined custom elements as upgraded instances themselves; clones of a parse that preceded define are otherwise permanently un-upgraded and wiring misses the property branch.
tags: [happy-dom, custom-elements, dom, runtime, templates, upgrade, testing]
confirmed: 2026-12-15
---

# Why

The compiler (`plugins/compiler/src/builders/imperative.mjs` `buildImperativeSite` +
`plugins/compiler/src/transform.mjs` `transformProgram`) hoists `template(...)` calls to module
evaluation (and emits `import "@hellajs/dom/features/custom-elements"` for hyphenated tags), so a
template's parse can precede the component's `customElements.define`. A clone of that parse is a
plain `HTMLElement`: `renderProp`'s custom-element gate (`element.tagName.includes("-") && key in
element`) misses and stringifies the value as an attribute, and the later insert-time platform
upgrade re-runs constructor field initializers, clobbering anything wired. The platform escape
hatch is dead in tests: happy-dom's `CustomElementRegistry.upgrade` carries JSDoc `Not implemented
yet.` with an empty body (`// Do nothing`). The fix (`packages/dom/lib/features/custom-elements.ts`
`containsCustomElement`/`upgradedShell`/`upgradeClones`/`upgradeClone`, registered into
`packages/dom/lib/internal/render.ts` via `setCloneUpgrader` and armed per builder in
`packages/dom/lib/runtime.ts` `parseBuilder`): at create-fn time, re-create each defined custom
element via `document.createElement` (which upgrades synchronously), move attributes and children
across, and walk descendants — wiring then always sees the real accessors and insertion never
re-upgrades.

# Evidence

Source read 2026-12-12: `node_modules/happy-dom/lib/custom-element/CustomElementRegistry.js`
(happy-dom 20.14.6: JSDoc `Not implemented yet.`, `upgrade(_root) { // Do nothing }`),
`plugins/compiler/src/builders/imperative.mjs` (`buildImperativeSite`),
`plugins/compiler/src/transform.mjs` (`transformProgram`, `collectStaticFeatures`,
`replaceJSXElement`), `packages/dom/lib/features/custom-elements.ts`,
`packages/dom/lib/internal/render.ts` (`setCloneUpgrader`, `cloneUpgrading`),
`packages/dom/lib/runtime.ts` (`parseBuilder`), and `renderProp`'s custom-element branch
(`packages/dom/lib/internal/utils.ts`). Verified by
`packages/dom/tests/custom-element-props.test.tsx` (6 tests since 2026-12-15 — it absorbed the
single test of the former `custom-element-upgrade.test.tsx`) and
`packages/dom/tests/features.test.ts` (3 custom-element feature-gating tests) within
`vp run coverage dom` exit 0 (53 files, 526 tests passed, re-read 2026-12-15).

# Test-design corollary

Three happy-dom behaviors (verified in happy-dom 20.14.6 source) make naive upgrade assertions lie:

- `cloneNode` NEVER upgrades (`node_modules/happy-dom/lib/nodes/node/Node.js`
  `[PropertySymbol.cloneNode]` instantiates `this.constructor`, so a pre-define parse's clone stays
  plain `HTMLElement`), but happy-dom's HTML parser DOES upgrade a POST-define parse inside
  `<template>` content (`HTMLTemplateElement.js` `innerHTML` → `HTMLParser.js` `getStartTagElement`
  → `Document.js` `createElementNS`, which instantiates the registered class even when
  `isTemplateDocumentFragment` is true — spec says template content never upgrades), and INSERTION
  into the document upgrades a defined-but-plain element (`HTMLElement.js`
  `[PropertySymbol.connectedToDocument]` → `[PropertySymbol.onCustomElementConnected]`,
  spec-correct).
- Consequence: a `mount(...)` + `toBeInstanceOf` test passes through the platform's insert-time
  upgrade with the create-path feature absent (vacuous) — `custom-element-props.test.tsx`
  `compiles a hyphenated tag whose template clone upgrades to the defined element` has exactly
  that shape (`mount(<my-icon id="icon"></my-icon>)` then `toBeInstanceOf(MockIcon)`), so it
  proves only that the tag is defined, not that the clone upgraded at create time — and a
  builder created AFTER `define`
  passes through the parser's upgrade (also vacuous). Assert the create fn in isolation,
  pre-insert, with builder creation BEFORE `define` — see `packages/dom/tests/features.test.ts`'
  feature-gating tests (`template(...)` → define → `build()` → instanceof).
