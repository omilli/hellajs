---
title: doc-snippets strict tier skips code blocks importing relative specifiers
description: "vp run doc-snippets never typechecks doc examples importing relative paths like ./components/x - EXTERNAL_IMPORT_RE treats every non-@hellajs/* from-specifier as external, so packages/ui concept pages emit no strict module and pass trivially."
tags: [ui, docs, doc-snippets, snippets, verification]
confirmed: 2026-12-13
---
# Why

Checks gating on `vp run doc-snippets` can misread a clean result as "the example typechecked". It did not run: any fenced block containing a static `import ... from` with a relative specifier (`./...`, `../...`) is dropped before emission. Consequently, `packages/ui/docs/concepts/{tabs,tooltip,...}.mdx` (whose examples import `./components/<name>`) produce no `.doc-snippets/run-<pid>-<suffix>/strict/packages_ui_docs_*` module at all — only blocks importing solely `@hellajs/*` or nothing (e.g., the dark-mode block in `packages/ui/docs/concepts/theming.mdx`) get emitted and checked. Never claim a skipped relative-import block typechecked; inspect the emitted run dir if verifying coverage, or scope evidence strictly to "zero diagnostics attributed to `<doc>.mdx`".

# Evidence

- `scripts/snippets/emit.ts` exports `EXTERNAL_IMPORT_RE = /^import\s[^"']*from\s+["'](?!@hellajs\/)[^"']+["']/`. Its JSDoc (`Bare specifier other than \`@hellajs/*\``) and `scripts/doc-snippets.ts`'s module comment (`static imports of bare specifiers other than \`@hellajs/*\``) describe bare specifiers, but the negative lookahead only excludes `@hellajs/`, so relative specifiers like `import { Button } from "./components/button"` and `import { App } from './App'` also match.
- `scripts/doc-snippets.ts::extractCheckableBlocks` filters `scripts/snippets/blocks.ts::extractBlocks(doc, ALL_LANGS)` and drops any block where `imports.some((statement) => EXTERNAL_IMPORT_RE.test(statement))`. (`scripts/skills-check.ts::checkableBlocks` shares the same `EXTERNAL_IMPORT_RE` check.) Note that `scripts/doc-snippets.ts::checkTier` exempts relative-specifier `TS2307` diagnostics only for code that reaches emission (such as dynamic `import("./relative")`), not static `import ... from` statements already dropped by `extractCheckableBlocks`.
- Verified via `./node_modules/.bin/vp run doc-snippets`: exited 0 (`checked 140 docs, 888 blocks (0 strict, 108 tutorial findings)`). Across all 64 `packages/ui/docs/**/*.mdx` files, 18 blocks across 13 files were skipped for relative imports (including `tooltip.mdx`, `tabs.mdx`, and block 1 of `theming.mdx`); only `.doc-snippets/run-*/strict/packages_ui_docs_concepts_theming_mdx.ts` (1 `@hellajs/core`-only block) was emitted. Outside `ui`, `packages/ssr/docs/concepts/ssr.mdx` and `packages/ssr/docs/patterns/ssr.mdx` (`import { App } from './App'`) are also skipped, whereas `packages/headless/docs/` has 0 relative imports and emits strict modules for all 46 docs.
