---
title: Client default compiles to imperative DOM emission; HellaNode is server-only currency
description: JSX client builds emit @hellajs/dom/runtime construction by default; mount/hydrate/child reject hand-built HellaNode input, and the AST survives only as the ssr/compiler contract.
tags: [compiler, dom, ssr, hellanode, jsx, imperative, architecture, bench]
confirmed: 2026-12-12
---

# Why

Earlier attempts to ditch the HellaNode runtime (direct DOM-emission compile, then hoisted
shell templates with per-instance holes) were rejected on memory/cost grounds, and the
conclusion "the HellaNode is the runtime composition currency" hardened into a rule. The
imperative-client flip reverses it through a different mechanism than either rejected attempt: cached template
clones (one parsed prototype per static html + optional parse-namespace key, `cloneNode(true)` per instance) plus
positional adoption for hydration — no per-instance shell allocation, no runtime AST walker, and the
AST is no longer a runtime input at all. What broke the deadlock:

- The compiler's emission split (`hellajs-compiler`, `plugins/compiler`) became wrapper-owned
  per-environment config (vite resolves `"ast"` for server/SSR builds and `"dom"` for client builds,
  rollup defaults `"dom"`, astro wires `viteHellaJS()` so Astro server/client environments resolve
  per environment), dissolving the "no-options invariant conflicts with a dual target" objection.
- `@hellajs/ssr` keeps a pure HellaNode stringifier (`assertNode` requires a `HellaNode` root);
  the compiler's `"ast"` target keeps emitting HellaNode objects, so the server pipeline is untouched.
- `mount`/`hydrate`/`child` accept flagged build fns (`TemplateBuildFn`, `isTemplate: true`) and throw
  on hand-built HellaNode input (`packages/dom/lib/mount.ts`, `packages/dom/lib/hydrate.ts`,
  `packages/dom/lib/runtime.ts`); hydration claims server nodes positionally through the construction
  calls themselves (`packages/dom/lib/internal/claims.ts` registered into
  `packages/dom/lib/internal/adoption.ts`), preserving element identity.

The earlier rejections remain valid for THEIR mechanisms: do not re-propose per-instance
shell templates with holes (memory cost verdict stands). The imperative-client design differs (shared
template cache, no holes), and the flip decision supersedes the "keep the AST as runtime
currency" rule.

# Evidence

Source read 2026-12-12:
- `packages/dom/lib/runtime.ts` (`template`/`fragment`/`mark`/`component`/`text`/`prop`/`on`/`direct`/`hook`/`errorConfig`/`child` compiler contract, `templateBuilders`/`fragmentBuilders` html+ns caches, `child` HellaNode rejection)
- `packages/dom/lib/mount.ts` + `packages/dom/lib/hydrate.ts` (`isTemplateBuild` gate rejecting hand-built HellaNode input)
- `packages/dom/lib/internal/adoption.ts` + `packages/dom/lib/internal/claims.ts` (positional claiming under `adopting()`, `adoptTemplateRoot`, `claimElement`, `claimFragmentRoots`)
- `packages/dom/lib/internal/render.ts` (no AST walker; `resolveNode`/`runReactiveChild` classify `Node`, arrays, `{ raw }`, `isTemplateBuild`, reactive fns, primitives)
- `packages/ssr/lib/ssr.ts` + `packages/ssr/lib/internal/walk.ts` + `packages/ssr/lib/internal/assert.ts` (pure HellaNode stringifier rejecting non-HellaNode roots)
- `plugins/compiler/src/pipeline.mjs` (default `target = "dom"`) + `plugins/compiler/src/builders/imperative.mjs` (dom emission)
- `plugins/vite/index.mjs` (per-environment `"ast"`/`"dom"` resolution), `plugins/rollup/index.mjs` (default `"dom"`), `plugins/astro/index.mjs` (`viteHellaJS()` wiring)
- Pinned by tests: `plugins/compiler/tests/transform.test.ts` (dom default pin), `plugins/vite/tests/target-option.test.ts`, `plugins/rollup/tests/target-option.test.ts`, `plugins/astro/tests/island-hydration.test.ts`, `packages/dom/tests/hydrate.test.tsx`, `packages/dom/tests/runtime.test.tsx`.
