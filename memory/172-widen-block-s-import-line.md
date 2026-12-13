---
title: Widen the block's import line when a standalone run throws ReferenceError for a core export
description: "A doc block that shows an import line but omits an export it calls (such as flush added to a block importing only signal and effect) passes vp run doc-snippets, because emitModules hoists and merges a doc-wide import union across same-family blocks, yet throws ReferenceError when executed standalone under node; widen the block's import line to every symbol it uses, never prepend the missing import in the probe."
tags: [docs, probe-d, doc-snippets, imports, flush, blocks, verification]
confirmed: 2026-12-13
---

# Why

Executing a doc block's result comments standalone (per `guides/docs.md` §Comment Style & No Test Assertions: copying the block verbatim into a scratch `.mts` under gitignored `.cache/` and running it under `node` against built `dist/`) runs with nothing else from the page in scope. Two shapes of missing import look identical on failure and take opposite fixes:

1. The block has **no** import line at all (a later block on the page legally omits what an earlier block showed, `guides/docs.md` §Import Style: `"Subsequent examples in the same doc may omit if they're the same"`). Here the probe is wrong, not the doc: prepend the omitted `import { ... } from "@hellajs/<pkg>"` to the probe source.
2. The block **has** an import line that lists some symbols and omits one it calls (e.g. `import { signal, effect } from '@hellajs/core'` above a `flush();` line). The doc is wrong: a partial import line violates `guides/docs.md` §Import Style and misleads a reader who copies the block and hits the same `ReferenceError`. Widen the block's import line to every symbol it uses; do not paper over it in the probe.

`vp run doc-snippets` cannot tell the two apart when any other same-family block in the doc imports the omitted export: `scripts/snippets/emit.ts` (`emitModules`) strips every block's imports via `splitImports` and hoists+merges them via `mergeImports` into one doc-wide top-level import union per language family (`LANGS_TS`: `typescript`/`ts`/`tsx`/`jsx`; `LANGS_JS`: `js`), while also nesting non-hoisted block bodies inside the previous block's `{ }` scope (`inline.join("\n{\n")`). An export imported by any earlier or later same-family block therefore resolves in every block of that family; only standalone execution catches a partial import line.

# Evidence

- `scripts/snippets/emit.ts` (`splitImports`, `mergeImports`, `emitModules`) and `scripts/doc-snippets.ts` (`checkTier`): doc-wide import-union hoisting per `LANGS_TS`/`LANGS_JS` family plus nested `{ }` scoping across inline blocks.
- `guides/docs.md` §Import Style (`"Subsequent examples in the same doc may omit if they're the same"`) and §Comment Style & No Test Assertions (confirm output comments by running plain `ts`/`js` blocks under `node` against built `dist/`).
- `packages/core/docs/api/effect.mdx` (`### Returning a Cleanup`), `packages/core/docs/concepts/reactivity.mdx` (`## Stopping Effects with scope`), and `packages/core/docs/patterns/reactivity.mdx` (`### Fetch Data as Input Changes`): all three carry widened `@hellajs/core` imports including `flush` and execute cleanly against `packages/core/dist/index.js` under `node` with every commented result matching.
- `./node_modules/.bin/vp run doc-snippets` (2026-12-13): `checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`; emitted modules in `.doc-snippets/` hoist one merged top-level `import { ... } from "@hellajs/core";` union across each doc's blocks (e.g. `packages_core_docs_api_effect_mdx.ts` hoists `import { signal, effect, flush, untracked } from "@hellajs/core";` at line 1 even though `untracked` is imported only in a later block).
