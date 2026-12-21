---
title: "Expect a component-body effect() to run on the server during ssr(): the ast target calls the component eagerly and effect() runs its fn at creation"
description: "Under the ast target every `<Comp />` compiles to `_hellaComponent(Comp, props)`, and `component()` runs the component body at once inside `scope(() => (result = fn(props)))`, while core's `effect()` executes its function synchronously at creation. An `effect` written in a component body therefore runs on the server for every `ssr()`, `ssr.async()`, or `ssr.stream()` render and again on the client at `hydrate`; a doc that says effects run only in the browser, or that parks browser-only side effects (`localStorage`, analytics) in a component `effect`, is wrong. Such side effects belong in an event handler or behind a `typeof window` guard."
tags: [ssr, effect, component, server, ast-target, docs, accuracy, hydrate, localStorage, probe]
confirmed: 2026-12-20
---

# Why

Docs and plans repeat "effects run only in the browser, after `hydrate`" as if `ssr` skipped
component bodies. It does not. The ast target compiles `<User id={id} />` to
`currentView(_hellaComponent(User, { id }))` at the call site, `component()` invokes the body
immediately, and `effect()` performs its first run synchronously inside the call. A route
handler that sets a view signal on the server therefore runs every component body the view
reaches, and each `effect` in them fires on the server: an analytics `fetch` is sent twice
(server and client) and a `localStorage` write throws there (`localStorage` is undefined under
node). Grade such a prose claim by executing it, never by reading it.

# Evidence

2026-12-20, plain node (v26.5.0) against built `dist/` bundles. Code compiled with
`transform(code, { filename: "probe.tsx", lang: "tsx", target: "ast" })` from
`plugins/compiler/index.mjs`, written as `.mjs` under gitignored `.cache/`, and imported
(`@hellajs/*` resolve through the root `node_modules`):

- `<Page />` whose body calls `effect(() => runs.push("effect body ran during ssr()"))`, then
  `console.log(ssr(<Page />), runs)` printed `html: <p>Page</p>` and
  `runs: [ 'effect body ran during ssr()' ]`.
- The shared-app shape `packages/router/docs/patterns/routing.mdx` `### Shared App` and
  `### Server: ssr()` show (`router({ routes, url: "/users/7" })`, the handler writing
  `currentView(<User id={params.id ?? ""} />)`, `User` calling `effect()` in its body, then
  `ssr(<App />)`) printed `html: <main><!--[--><h1>User 7</h1><!--]--></main>` and
  `serverLog: [ 'effect body ran: localStorage is undefined' ]`.
- Source: `packages/dom/lib/runtime.ts` `component`
  (`const dispose = scope(() => (result = fn(props)));`); `packages/core/lib/effect.ts` `effect`
  (`const result = effectNode.fn(); // Execute and track dependencies`, run before the function
  returns); the compiler output imports `{component as _hellaComponent} from "@hellajs/dom/runtime"`
  and emits the call at the JSX site.
