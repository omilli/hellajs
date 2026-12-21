---
title: "Probe compiled child shapes before pinning ssr head-hoist tests: props.children flattens one level and a static empty element carries no children key"
description: "The hellajs-compiler ast target compiles `{props.children}` to `[].concat(props.children)` (one-level flatten) and a static empty JSX element to `{ tag, static: true }` with no `children` key, so a component-wrapped `<title>{props.children}</title>` forwards a FLAT children array (it hoists with or without array flattening in the hoist) while nested arrays inside head tags arise only from literal array children or getters resolving to arrays, and `node.children === undefined` is the compiled shape of `<title />`."
tags: [ssr, hellajs-compiler, ast-target, children, head-hoist, hoistHead, collectHeadText, headParityCases, test-design, verification]
confirmed: 2026-12-21
---

# Why

Deciding which test inputs discriminate a head-hoist change (`hoistHead`/`hoistHeadAsync` in `packages/ssr/lib/internal/head.ts`) by reading the JSX source guesses wrong in two ways:

1. A wrapper such as `const TitleBox = (props) => <title>{props.children}</title>` fed `<TitleBox>Page - {signal("Ada")}</TitleBox>` LOOKS nested (`children: [children]`), but the compiler emits `children: [].concat(props.children)`, a flat array. Its title text therefore hoists under the pre-flattening hoist too, so a wrapper-only scenario passes against pre-fix code and proves nothing about array recursion. The discriminating shapes are a literal array child (`<style>{["a { ", () => "color: red", " }"]}</style>` compiles to `children: [[...]]`) and a getter resolving to an array (`{() => Promise.resolve(["Async ", () => Promise.resolve("Title")])}` compiles to a single getter child, no double wrap).
2. `<title></title>` / `<title />` compile to `{ tag: "title", static: true }` with NO `children` key, so a `node.children === undefined ? "" : ...` arm in the hoist is reachable through the plain public path with a static empty element; a title with text never reaches it.

Without the probe, coverage of a new children-undefined branch is chased with contrived hand-built nodes, and a wrapper-only parity row ticks a DoD it never verified.

# Evidence

Verified 2026-12-21 by executing the compiler engine directly from the repo root:

    node -e 'import("./plugins/compiler/index.mjs").then(async ({ transform }) => console.log((await transform(code, { filename: "probe.tsx", lang: "tsx", target: "ast" })).code))'

Outputs read (verbatim shapes):

- `const TitleBox = (props) => <title>{props.children}</title>` + `<TitleBox>Page - {signal("Ada")}</TitleBox>` → `const TitleBox = props => ({ tag: "title", children: [].concat(props.children) })` and `_hellaComponent(TitleBox, { children: ["Page - ", signal("Ada")] })`.
- `<style>{["a { ", () => "color: red", " }"]}</style>` → `{ tag: "style", children: [["a { ", () => "color: red", " }"]] }` (no `CallExpression` in the child, so it bakes in statically).
- `<title>{() => Promise.resolve([...])}</title>` → `{ tag: "title", children: [() => Promise.resolve([...])] }`.
- `<div><title></title><style></style></div>` → `_hellaStatic = { tag: "div", children: [{ tag: "title", static: true }, { tag: "style", static: true }], static: true }` (no `children` key on the head tags).

Corroborated by a pre-fix test run (`vp test` over `packages/ssr/tests/ssr.test.tsx`, `ssr-async.test.tsx`, `ssr-stream.test.tsx` with `dist/internal/head.js` read back as pre-fix via `rg -c collectHeadText` → 0 before and after): the wrapper-title parity row failed only on the literal-array `<style>` (received `<div><style>a { <!--[-->color: red<!--]--> }</style><p>body</p></div>`), the title text `Page - Ada` already hoisted.

Source: `plugins/compiler/index.mjs` (`transform`), `plugins/compiler/src/processors/children.mjs` (children codegen), `plugins/compiler/src/utils/reactive.mjs` (`maybeReactive`, `containsCall`); `packages/ssr/lib/internal/head.ts` (`hoistHead`, `hoistHeadAsync`, `collectHeadText`, `collectHeadTextAsync`); `packages/ssr/tests/helpers.tsx` (`headParityCases`).
