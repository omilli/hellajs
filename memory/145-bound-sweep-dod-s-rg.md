---
title: Bound a sweep DoD's rg pattern and verify its baseline match set before contracting it
description: A multiline rg sweep bridged by a lazy [\s\S]*? runs past the call it describes to the next "}, {" anywhere later in the file, so its promised "returns no matches" can be unreachable; run the exact pattern on the baseline and read every match start before writing it into a DoD.
tags: [plans, sweeps, rg, dod, false-positives, mdx, verification]
confirmed: 2026-12-13
---
# Why

A sweep DoD is only as good as its predicate. Two failure shapes, opposite directions:

- Lazy bridge: a pattern such as `css\(\s*\{[\s\S]*?\}\s*,\s*\n?\s*\{` does not stop at the call it describes. From a legitimate single-argument call `css({` it runs forward across prose and code blocks to the next `}` followed by `,{` anywhere later in the file — even inside an unrelated call such as `vars({ ... }, { ... })` — so it reports a leftover where none exists. The DoD's "returns no matches" is then unreachable without distorting correct docs, and the baseline count it cites already includes the false positives.
- Nesting-blind: the opposite tightening, `[^{}]*`, misses the forms it must catch whenever the first object carries a nested `{ ... }` block.

Bound each object argument to its nesting depth (for example `\{(?:[^{}]|\{[^{}]*\})*\}` for one level of nested braces, or a quote-aware balanced delimiter scan for arbitrary depth) and inspect every baseline match start before contracting the command in a DoD.

# Evidence

2026-12-13, verified against `packages/css/docs` (17 `.mdx` files, 59 `css(` calls; `ripgrep 15.1.0`; sweep-DoD contract rules in `.agents/skills/plan/SKILL.md` Phase 3 Trap 5):

- Lazy bridge (`rg --count-matches -U "css\(\s*\{[\s\S]*?\}\s*,\s*\n?\s*\{" -g '*.mdx' packages/css/docs`) reported 4 matches across 3 files:
  - `packages/css/docs/concepts/styling.mdx` (2 pure false positives; the file has zero two-argument `css()` calls): the single-argument `css({` under `## Global Styles` spanned 135 lines to the `}, {` of `vars({ ... }, { media: ... })` under `## Reactive Theming`, and the single-argument `css({` under `## Server Rendering` spanned 60 lines to the `}, {` of `vars({ ... }, { host: root, scoped: ':host' })` under `## Web Components and Shadow DOM`.
  - `packages/css/docs/api/css.mdx` (1 false-start match): the single-argument `css({` under `## Basic Usage` spanned 173 lines across intervening code blocks to the `}, {` of the real two-argument call under `### Shadow DOM Hosts`.
  - `packages/css/docs/api/removecss.mdx` (1 true match under `### Removing from a Host`).
- Nesting-blind (`rg -n -U "css\(\s*\{[^{}]*\}\s*,\s*\n?\s*\{" -g '*.mdx' packages/css/docs`) exited 1 (zero matches), missing both real two-argument `css()` calls because each first argument contains nested `':host': { ... }` selector blocks.
- Nesting-aware (`rg -n -U "css\(\s*\{(?:[^{}]|\{[^{}]*\})*\}\s*,\s*\n?\s*\{" -g '*.mdx' packages/css/docs`) returned the exact 2 true two-argument calls (`packages/css/docs/api/css.mdx` under `### Shadow DOM Hosts` and `packages/css/docs/api/removecss.mdx` under `### Removing from a Host`), matching a quote-aware paren-balanced scan across all 17 `.mdx` files and 59 `css(` calls (0 false positives, 0 false negatives).
