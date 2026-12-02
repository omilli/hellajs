---
title: Parse docs fences with scripts/utils/object-literals.ts prepareCode before any Babel scan
description: "@babel/parser throws, even with errorRecovery, on TypeScript under jsx-only plugins and on statement-level adjacent JSX elements, so a fence scanner that swallows the exception reports zero findings for 104 jsx-tagged fences that carry TypeScript and 12 adjacent-JSX fences in the docs corpus; run prepareCode (frontmatter-only astro, exercise blank to null, trailing semicolon after a statement-level JSX closer) and retry with the typescript+jsx superset, and cross-check any scanner zero with a crude regex count before calling a sweep done."
tags: [docs, fences, babel, parser, jsx, typescript, sweep, scanner, guard, lint:structure, false-negatives]
confirmed: 2026-12-02
---
# Why

A fence-scanning tool (the object-literal break guard, a sweep rewriter, any AST inventory over docs) that parses with `@babel/parser` using the fence tag's own plugins and treats a thrown parse as "nothing to report" has two systematic blind spots in this repo, and both read as a clean result:

- `jsx`-tagged fences that carry TypeScript (`import type { Signal }`, `type Todo = { … }`): Babel throws `Unexpected token, expected "from"` under jsx-only plugins even with `errorRecovery: true`. 104 of 2198 in-scope fences (packages docs, site pages, tutorials, guides, skills rules) are in this state, against `guides/docs.md` §Language Tags, which says TypeScript features with JSX take `tsx`. The dom docs are the densest (`api/on.mdx`, `api/foreach.mdx`, `api/portal.mdx`, `concepts/components.mdx`).
- Statement-level adjacent JSX elements (`<p>One</p>` then `<p>Two</p>` as separate expression statements, a result comment between them allowed): Babel applies no ASI before `<` (TypeScript does) and raises `Adjacent JSX elements must be wrapped in an enclosing tag` as an unrecoverable error. 12 fences, all in `packages/dom/docs`.

Genuinely unparseable fragments after preparation: `guides/docs.md` (the `// ❌ Pseudo-syntax — not valid TypeScript` block) and `packages/resource/resource-comparison.md` (bare `retry:` / `retryDelay:` members). Treat those as unchecked, never as clean.

`scripts/utils/object-literals.ts` is the canonical workaround: `prepareCode(code, lang)` blanks everything but an astro fence's frontmatter, rewrites the exercise-blank empty block comment to `null` (same length), appends `;` at the end of a depth-0 line closing a JSX element when the next statement (past blank lines and `//` comments) opens another element (inside a parent the `;` is a text child), and `parseFence` tries the tag's plugins with the `typescript`+`jsx` superset as fallback. No existing token moves, so line and column report exactly.

# Evidence

2026-12-02: `extractBlocks` + `parse` under each fence's own plugins over 2198 fences threw for 104; the sweep's first pass reported `files with hits: 0` for `packages/dom/docs/concepts/components.mdx` while `type Todo = { id: number; text: string; done: boolean }` and `signal({ id: 1, text: "Learn HellaJS", done: false })` stood on single lines. After the fix, the same inventory reported 58 further nodes across 16 files (dom 32, router 18, ssr 5, todo tutorial 2, css 1), the crude regex cross-check (single-line brace group with two or more top-level `key:` members) found nothing the AST missed, and injected violations in a jsx-with-TS fence, an adjacent-JSX fence, an exercise-blank fence, and an astro frontmatter all produced `vp run lint:structure` findings. `vp run lint`, `vp run doc-snippets` (0 strict, 888 blocks) and `vp run skills-check` green afterwards.
