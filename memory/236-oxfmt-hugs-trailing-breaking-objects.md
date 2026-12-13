---
title: oxfmt hugs trailing breaking objects but expands multi-object styling calls
description: "In fmt-governed source (lib, tests, registry, examples src), oxfmt hugs a sole or trailing breaking object after non-object single-line args (`style({`, `style(\"card\", {`, `vars(tokens, {`) and expands multi-object or non-trailing-breaking calls one argument per line — never sweep `}, {` joins into fmt-governed files or expand trailing-object calls against `vp check`."
tags: [oxfmt, formatting, style, css, sweep, hug]
confirmed: 2026-12-13
---
# Why

The full css hug convention (`guides/docs.md` §Code Examples, enforced by `vp run lint:structure` via `scripts/doc-structure/check-example-conventions.ts` for `packages/css/docs/`) — including consecutive-object `}, {` joins — applies only where oxfmt does not run (`**/*.md`, `**/*.mdx`, `.agents/**`, `docs/**` in `vite.config.ts` `fmt.ignorePatterns`). Real source (`packages/*/lib`, `packages/*/tests`, `packages/ui/registry`, `examples/*/src`) is governed by `vp check` / `vp fmt` with no call-argument-hugging option in `node_modules/oxfmt/configuration_schema.json`.

In fmt-governed files, oxfmt splits breaking styling calls into two enforced layouts:

- **Hugged:** a sole breaking object (`style({ ... })`) or a trailing breaking object preceded only by non-object, single-line arguments whose call head fits within `printWidth` (100) — e.g. `style("card", { ... })`, `vars(tokens, { ... })`, `removeStyle("card", { ... })`, `style([a, b], { ... })`, `style("card", base, { ... })`. Expanding these one argument per line fails `vp check` and is collapsed back into the hug by `vp check --fix`.
- **Expanded one argument per line:** any breaking call with two or more object-literal arguments (`style({ ... }, { label: "btn" })`, `vars({ ... }, { scoped: ".header" })`, `style("card", { ... }, { layer: "base" })`), a non-trailing breaking argument (`style({ ... }, opts)`, multiline array + options object), or a call head before the trailing `{` exceeding `printWidth` (100). Hand-written `}, {` hugs fail `vp check` and are reverted by `vp check --fix` — and because `scripts/doc-structure/check-tutorial-parity.ts` checks Complete-Code tutorial fences byte-for-byte against `examples/*/src/*`, multi-object calls in example source carry the expanded form into tutorials too.

# Evidence

- `vite.config.ts` (`fmt.ignorePatterns`: excludes md/mdx/docs/.agents, not `examples/**`) and `node_modules/oxfmt/configuration_schema.json` (default `printWidth: 100`, `objectWrap: "preserve"`, no call-argument-hugging option).
- `./node_modules/.bin/vp fmt --stdin-filepath=packages/css/tests/style.test.ts` (2026-12-13): collapsed expanded `style(\n  "card",\n  {\n    padding: "1rem",\n    color: "red",\n  },\n);`, `vars(\n  tokens,\n  {\n    scoped: ".card",\n    prefix: "app",\n  },\n);`, and `style(\n  [a, b],\n  {\n    label: "card",\n    layer: "base",\n  },\n);` into hugged `style("card", {`, `vars(tokens, {`, `style([a, b], {`, and preserved `style("card", base, {`; expanded `style({ ... }, { label: "card" })`, `style({ color: "red" }, {\n  label: "card",\n  layer: "base",\n})`, `style("card", { ... }, { layer: "base" })`, `style({ ... }, opts)`, multiline-array + options, and >100-col call heads one argument per line.
- `./node_modules/.bin/vp check --no-lint packages/ui/registry/card/card-css.ts packages/css/tests/ssr.test.ts packages/css/tests/style.test.ts packages/css/tests/vars-scoped.test.ts` (2026-12-13) → exit 0 (`card-css.ts` hugs `style("card", { ... })` throughout; `ssr.test.ts`, `style.test.ts`, `vars-scoped.test.ts` expand two-object `style({ ... }, { label: ... })` / `vars({ ... }, { scoped: ... })`).
- `./node_modules/.bin/vp fmt --check examples/ssr-streaming` (2026-12-13) → exit 0 (10 files matched); `scripts/doc-structure/check-tutorial-parity.ts` (`blockMatchesFile`) and `scripts/doc-structure/check-example-conventions.ts` (`cssDocsScope`).
