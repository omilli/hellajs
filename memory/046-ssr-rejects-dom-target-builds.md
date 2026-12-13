---
title: SSR rejects dom-target builds; two-target harnesses compile component source at the ast target
description: A consumer-component hydration harness cannot bind the built registry module for its server arm — ssr() throws on flagged builds — so compile the component source with hellajs-compiler at the ast target (and bind ssr-variant deps) for ssr, binding the built dist artifact only to the client arm.
tags: [ssr, dom, hydrate, registry, two-target, harness, testing]
confirmed: 2026-12-12
---
# Why

The built `dist/registry/**` artifacts are dom-target (flagged-build) currency (`scripts/bundle/registry.ts` `transformRegistrySource` compiles with `hellajs-compiler` at default `target: "dom"`). Calling one returns a `mark`-ed `TemplateBuildFn` (`isTemplate: true`, `typeof === "function"`), and `ssr()` does not classify `isTemplate` builds:
- At the root, `assertNode` rejects the function immediately with `[ssr] ssr: node must be a HellaNode (object with a tag), received function` (same for `ssr.async` and `ssr.stream`).
- As a child inside a HellaNode, `walkChild` / `walkChildGen` dispatch non-`isDynamic` functions through `resolveDeep` / `resolveAsyncDeep`, which invoke the build fn — under happy-dom it constructs a real DOM `Element` that lacks `.tag` and stringifies to `[object HTML…Element]` garbage inside `<!--[-->…<!--]-->` (and without a DOM, `template()` / the build throws on missing `document`).

Either way the server arm of a two-target harness cannot share the client arm's built registry module. The Astro integration avoids this because `vite-plugin-hellajs` compiles island and registry SOURCE per environment (`ast` on server, `dom` on client) and `astro-plugin-hellajs` adds the `"ssr"` export condition to `ssr` and `prerender` environments so JSX-bearing `@hellajs/*` packages (like `@hellajs/headless`) resolve their ast-compiled `dist/ssr` variant. A test harness reproducing that shape must do the same: call `transform` from `hellajs-compiler` with `{ filename, lang: "tsx", target: "ast" }` (`compileJsx` in `utils/test-helpers.js` hardcodes `lang: "jsx"` and does not strip TypeScript), strip the compiled `export ` prefixes (`runCompiledModule` strips `import` only and evaluates via `new Function`, which cannot carry ESM export syntax), re-emit the export names as a plain object for the module map, bind JSX-bearing package deps like `@hellajs/headless` to their `dist/ssr/index.js` build on the server arm, and bind the built `dist/registry/**` module only to the client arm `hydrate` consumes.

# Evidence

Verified 2026-12-12:
- `ssr(mark(() => …))` throws `[ssr] ssr: node must be a HellaNode (object with a tag), received function`; `ssr({ tag: "div", children: [build] })` invokes the build and emits `<div><!--[-->[object HTMLDivElement]<!--]--></div>`.
- `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/ui/tests/components/accordion/accordion-hydrate.test.tsx --run` passes (3/3) using `transform(ACCORDION_SOURCE, { filename: "accordion.tsx", lang: "tsx", target: "ast" })` + `packages/headless/dist/ssr/index.js` for the server arm and `dist/registry/accordion/css/accordion` for the client arm.
- Source: `packages/ssr/lib/internal/assert.ts` (`assertNode`), `packages/ssr/lib/ssr.ts` (`ssr`, `walkChild`), `packages/ssr/lib/internal/walk.ts` (`walkChildGen`), `packages/ssr/lib/internal/resolve.ts` (`resolveDeep`, `resolveAsyncDeep`), `packages/dom/lib/runtime.ts` (`template`, `mark`, `component`), `scripts/bundle/registry.ts` (`transformRegistrySource`), `utils/test-helpers.js` (`compileJsx`, `runCompiledModule`), `plugins/vite/index.mjs`, `plugins/astro/index.mjs` (`astro-hellajs-ssr-conditions`).
