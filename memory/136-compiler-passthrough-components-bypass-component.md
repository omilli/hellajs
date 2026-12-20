---
title: Compiler passthrough components (ForEach, Portal, Lazy) bypass the component() wrapper
description: "buildComponentCall wraps JSX component calls in the @hellajs/dom/runtime component() uid unless the tag identifier is in PASSTHROUGH_NAMES = { ForEach, Portal, Lazy } - those emit direct Tag(props) calls with anchor-owned cleanup, so prose claiming the compiler wraps EVERY component call overclaims."
tags: [compiler, dom, component, PASSTHROUGH_NAMES, scope, docs-claims]
confirmed: 2026-12-15
---
# Why

`buildComponentCall` (`plugins/compiler/src/builders/component.mjs`) wraps a JSX component position in `componentCallee(tagCallee, finalProps)` (where `componentCallee` is the transform-collected `@hellajs/dom/runtime` uid for `component`, e.g. `_hellaComponent`) only when the tag is not a bare identifier in `PASSTHROUGH_NAMES` (`plugins/compiler/src/constants.mjs`: `new Set(["ForEach", "Portal", "Lazy"])`). For those three tags, `replaceJSXElement` (`plugins/compiler/src/transform.mjs`) injects a named `@hellajs/dom` import via `PASSTHROUGH_INJECTORS` (`plugins/compiler/src/utils/passthrough.mjs`) instead of collecting the runtime `component` helper, and `buildComponentCall` emits `Tag(finalProps)` directly on both `dom` and `ast` targets. (Other `isDynamic` built-ins such as `Transition` and `Suspense`, and member-expression tags, are not in `PASSTHROUGH_NAMES` and still compile through `component()`, which returns `isDynamic` render functions verbatim with the scope chained.)

`ForEach`, `Portal`, and `Lazy` manage disposal through anchor-owned cleanup (`getState(anchor).{forEach,portal,lazy}Cleanup` plus `registry.addEffect(anchor, ...)`), so user-visible teardown still holds, but the mechanism-level claim that the compiler wraps *every* component call in `component()` is false. Prose in dom/compiler docs and agent files must say "wraps component calls" or "non-passthrough component calls", never "wraps every component call". A JSX tag is still an identifier reference in source, and the injector covers emitted code only: a `.tsx` file using `<ForEach>` needs the named `@hellajs/dom` import for the type-checker (dropped, `vp check` reports TS2304 per tag while `vp test` still passes), so derive a split or moved test file's import union from its JSX tags, not from the symbols its tests name.

# Evidence

Verified against source 2026-12-13:
- `plugins/compiler/src/constants.mjs` (`PASSTHROUGH_NAMES = new Set(["ForEach", "Portal", "Lazy"])`)
- `plugins/compiler/src/utils/passthrough.mjs` (`PASSTHROUGH_INJECTORS`)
- `plugins/compiler/src/transform.mjs` (`replaceJSXElement` passthrough vs `collectRuntime(ctx, "component")` dispatch)
- `plugins/compiler/src/builders/component.mjs` (`buildComponentCall` passthrough early return vs `callExpression(componentCallee, [tagCallee, finalProps])`)
- `plugins/compiler/tests/transform.test.ts` (`calls passthrough components directly and injects their imports`) and `plugins/compiler/tests/imperative.test.ts` (`still compiles component call sites through component() under the dom target`)
- `packages/dom/lib/ForEach.ts`, `packages/dom/lib/Portal.ts`, `packages/dom/lib/Lazy.ts`, `packages/dom/lib/internal/cleanup.ts` (anchor-owned `{forEach,portal,lazy}Cleanup` slots) and `packages/dom/lib/runtime.ts` (`component()` `isDynamic` passthrough)
- `packages/dom/AGENTS.md` (`@hellajs/dom/runtime` section notes `component()` is "emitted by the compiler for every non-passthrough JSX component call")
- Empirical `transform()` check (`plugins/compiler/index.mjs`) on both `dom` and `ast` targets confirmed direct `ForEach`/`Portal`/`Lazy` calls with `@hellajs/dom` imports and `_hellaComponent(...)` wrapping with `@hellajs/dom/runtime` imports for `Transition`, `Suspense`, and user components.
- Re-verified 2026-12-15: `transform()` (`target: "dom"`) on `<ForEach each={a} use={…}></ForEach>` printed `ForEach({ each: a, use: … })` plus an injected `import {ForEach} from "@hellajs/dom";`; `packages/dom/tests/foreach-keys.test.tsx` with `ForEach` dropped from its import passed `vp test` (15/15) and failed `vp check` with `typescript(TS2304): Cannot find name 'ForEach'`.
