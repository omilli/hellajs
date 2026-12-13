---
title: Ship JSX-bearing @hellajs packages an ssr export condition; astro consumers resolve it through a configEnvironment hook
description: An ast-compiled dist/ssr variant behind a bundler-only "ssr" condition makes JSX-bearing packages server-safe; vite omits "ssr" from server defaults (and ssr.noExternal is a no-op for condition selection), so plugins/astro adds "ssr" to ssr and prerender via a configEnvironment hook.
tags: [ssr, astro, vite, export-conditions, headless, dist, configenvironment, prerender]
confirmed: 2026-12-12
---

# Why

A JSX-bearing `@hellajs/*` package ships two dist arms: the regular `import` arm (dom-target,
`template()` builders at module scope, client-only) and an `ssr` arm (`dist/ssr/*.js`,
ast-compiled HellaNode literals, zero `template()`/`fragment()` builders — safe to import in
bare Node). The `ssr` condition is bundler-only: Node ignores it unless `--conditions ssr` is
passed, so any tool resolution path that falls through to Node picks the dom arm and dies at
module evaluation with `document is not defined`. Vite does not fix this by itself: it
internalizes symlinked workspace packages into the server bundle (so `ssr.noExternal` changes
nothing about which arm resolves) and resolves server environments with
`DEFAULT_SERVER_CONDITIONS` (`["module", "node", "development|production"]`), which omits
`"ssr"` — the `import` arm wins and the module-scope `template()` call throws. Setting
`ssr.resolve.conditions` only feeds Vite's `ssr` environment, never custom server environments
such as Astro's `prerender` environment (where static pages build). In Astro 7.2,
`createViteBuildConfig` also replaced user `environments.prerender` (and `client`) wholesale;
Astro 7.3+ (7.3.5 / 7.4.13) spreads `...userPrerender` / `...userSsr` / `...userClient`, but
`plugins/astro` peers on `astro: ^7.0.0` and keeps the `configEnvironment(name, config)` hook
in `plugins/astro/index.mjs` (`astro-hellajs-ssr-conditions`) so both `ssr` and `prerender`
resolve `"ssr"` zero-config across all Astro 7.x versions without colliding with user
`environments` config. Client environments keep the default client condition set, so they
resolve the dom arm and hydrate the server markup.

# Evidence

Verified against source and live probes (2026-12-12; `astro 7.4.13` / `vite 8.3.8` in `docs/`,
`astro 7.3.5` in `examples/astro-islands/`, `plugins/astro` peer `astro: ^7.0.0`):

- Bare Node `import("@hellajs/headless")` throws `ReferenceError: document is not defined` at
  `parseWithContext ← parseBuilder ← template ← packages/headless/dist/popover.js:1:19` (dom
  arm via `"import"`); `node --conditions ssr -e 'import("@hellajs/headless")'` resolves
  `packages/headless/dist/ssr/index.js` cleanly (56 exports, `typeof popover === "function"`).
- `packages/headless/package.json` wires `"ssr": "./dist/ssr/..."` ahead of `"import"` on `.`,
  `./utils`, `./utils/*`, and `./*`. `packages/headless` is the only workspace with `.tsx`
  sources under `lib/` (21 `.tsx` files), so `scripts/bundle/ssr-build.ts` (`buildSsrModules`,
  called from `scripts/bundle/esbuild-build.ts` `buildIndividualModules`) emits `dist/ssr/**`
  (50 `.js` files) for it alone. Its external imports are `@hellajs/core`, `@hellajs/dom`
  (`ForEach`, `Portal`, `$ref`, `registry`), `@hellajs/dom/runtime` (`component` only — zero
  `template()`/`fragment()` calls), and `@hellajs/dom/features/{hooks,direct-events,namespaces}`,
  all server-safe at module scope.
- `plugins/astro/index.mjs` (`astro-hellajs-ssr-conditions`) implements
  `configEnvironment(name, config)` appending `"ssr"` to `config.resolve.conditions` when
  `name === "ssr" || name === "prerender"`; `docs/astro.config.mjs` registers `hellajs()` with
  no `@hellajs/*` aliases and no custom `vite.ssr` or `vite.environments` config.
- Vite 8.3.8 (`docs/node_modules/vite/dist/node/chunks/node.js`, `DEFAULT_SERVER_CONDITIONS`
  and `resolveConfig` live probe): default server conditions are
  `["module", "node", "development|production"]` (no `"ssr"`); `ssr.resolve.conditions: ["ssr"]`
  populates `environments.ssr.resolve.conditions` (`["ssr"]`) but leaves
  `environments.prerender.resolve.conditions` at the server default; the `configEnvironment`
  hook sets both `ssr` and `prerender` to `["ssr"]` while `client` keeps
  `["module", "browser", "development|production"]`.
- Astro 7.4.13 (`docs/node_modules/astro/dist/core/build/vite-build-config.js`,
  `createViteBuildConfig`, and Astro 7.3.5 in `examples/astro-islands/`) now destructures and
  spreads `...userPrerender` / `...userSsr` / `...userClient` (fixing Astro 7.2's wholesale
  environment replacement, `withastro/astro#17760`), verified by calling `createViteBuildConfig`
  with `environments.prerender.resolve.conditions: ["ssr"]`.
- Prior Astro 7.2.0 / rolldown-vite 8.3.4 build probe (2026-10-29): `astro build` without the
  condition failed at `/ui/breadcrumb` (`parseWithContext ← template ← chunks/menu_*.mjs:7`,
  confirming the headless dom dist was inlined rather than externalized); enabling the
  `configEnvironment` hook made `astro build` (186 pages) and `astro dev` pass with zero
  `document is not defined` errors and no source alias.
