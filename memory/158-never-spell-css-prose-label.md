---
title: Never spell css({ ... }) or style({ ... }) in a prose label; lint:structure reads every line
description: "`vp run lint:structure`'s INLINE_CSS_OBJECT_RE (`/(css|style)\\(\\{[^}\\n]*\\}\\)/` in `scripts/doc-structure/check-example-conventions.ts`) tests every line of every mdx file, fence or prose, so a Code Explanation bullet label such as `- **`css({ ... })`**:` fails with \"single-line css()/style() object argument — break it across lines\"; write the label as `css`, `style`, `css(obj)`, or with nested braces (`css({ button: { ... } })`), and expect the check outside `packages/css/docs` too although the guide scopes it there."
tags: [docs, lint-structure, guard, prose-label, code-explanation, css, examples, sweep]
confirmed: 2026-12-13
---

# Why

Normalizing a tutorial's broken double-backtick bullet label (`` `css``({ ... })` ``) to a clean single-backtick code span turns the line into a guard failure: the hug-and-break check is documented for `packages/css/docs` styling code, but its regex has no fence gate and no code-span masking, so it fires on prose everywhere. The old double backtick dodged it by accident (`css``(` is not `css(`). Six tutorials failed `vp run lint:structure` at once after the label cleanup, each a one-line false positive that costs a gate run and a round-trip to diagnose.

# Evidence

2026-11-27, in a worktree after rewriting the tutorial Code Explanation labels: `vp run lint:structure` exited 1 with six findings "single-line css()/style() object argument" at `examples/astro-islands/tutorial.mdx` (two), `examples/blog/tutorial.mdx`, `examples/counter/tutorial.mdx`, `examples/ssr-routing/tutorial.mdx`, `examples/theme-switcher/tutorial.mdx`, all on `- **`css({ ... })`**:` or `- **`style({ ... })`**:` bullet lines. Relabeling to `css`, `style`, and `` `css` for `body` and `a` `` restored exit 0; the nested-brace labels `css({ button: { ... } })` in `examples/ssr-islands/tutorial.mdx` and `style({ ..., h1: { ... } })` in `examples/blog/tutorial.mdx` never tripped it. Source (`scripts/doc-structure/check-example-conventions.ts`, `checkExampleConventions`): `const INLINE_CSS_OBJECT_RE = /(css|style)\(\{[^}\n]*\}\)/;` runs `if (INLINE_CSS_OBJECT_RE.test(line))` on every non-fence-delimiter line of `collectMdxCorpus()` with neither `inJsxFence` (unlike the `WRAPPED_ATTR_RE` check immediately above) nor `inCodeFence && cssDocsScope` (unlike the `packages/css/docs` block immediately below). Re-verified 2026-12-13: `node ./scripts/doc-structure.ts` (`vp run lint:structure`) exits 0 (`Docs structure clean (308 mdx files, 8 checks)`), and the regex still matches `- **`css({ ... })`**:` / `- **`style({ ... })`**:` while ignoring `css`, `style`, `css(obj)`, `` `css` for `body` and `a` ``, and nested-brace labels.
