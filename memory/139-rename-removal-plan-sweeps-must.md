---
title: Rename/removal plan sweeps must cover all packages' docs code examples
description: An API consumed by sibling-package docs code examples breaks those examples silently - scope rename/removal rg sweeps over every packages/*/docs tree, not just the owning package, examples, and skills rules.
tags: [sweep, blast-radius, cross-package, docs, rename, plans]
confirmed: 2026-12-13
---
# Why

A plan scoped to the owning package plus examples and skill rules can still leave a live call to the removed API in a sibling package's published docs code block. Sibling docs routinely demonstrate their own feature through another package's API, so a rename in package A invalidates code fences in package B's docs even when A's own docs are clean. The stale fence ships to users as a non-compiling example: neither package-scoped coverage nor `vp run lint` / CI catches it (`package.json` `lint:guards` runs `doc-links`, `doc-structure`, `em-dash`, and `skills-check` - none typecheck `packages/*/docs` fences; `vite.config.ts` excludes `**/*.mdx`), and `scripts/doc-snippets.ts` is a standalone audit tool outside lint/CI that also leaves `js`-tagged blocks unchecked (`checkJs: false`), skips external-import blocks, and treats tutorials as informational.

# Evidence

Removing the `@hellajs/dom` wrapper `bind()` method (commit `c377107b`, 2026-11-12; `DomWrapperBase`/`DomRef` in `packages/dom/lib/types/nodes.d.ts` and `createReactive` in `packages/dom/lib/internal/reactive.ts` expose `text()`/`attr()`/`on()`/`e()`/`hooks()` with no `bind()`): a sweep scoped only to `packages/dom`, `examples/`, and `.agents/skills/dom-best-practices/rules/` missed a cross-package docs caller, whereas `rg '\.bind\(' packages/ docs/src --glob '!*.d.ts'` across all packages surfaced `packages/ssr/docs/patterns/ssr.mdx` under `### Bind a Node with $ref` calling `span.bind(() => String(count()))` on a dom `DomRef` (now `span.text(() => String(count()));`). Across `packages/*/docs/**/*.mdx`, 108 files import from another `@hellajs/*` package, and `.github/workflows/ci.yml` + `package.json` confirm `vp run doc-snippets` is not part of `vp run lint` or `vp run coverage`.
