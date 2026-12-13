---
title: Spell backticks inside inline-code rg patterns as x60 escapes
description: "A plan DoD that embeds an rg command in an inline code span cannot carry a literal backtick — the span closes at the first backtick and the command becomes unextractable (a worker extracting fences gets a truncated pattern that matches nothing); spell every backtick in the pattern as the rg escape `\\x60` instead."
tags: [plans, dod, rg, backtick, inline-code, markdown, extraction]
confirmed: 2026-12-10
---

# Why

Plan contracts pin DoD probes as rg commands inside single-backtick inline code spans, and the
patterns often quote doc text that itself carries backticks (file citations such as
"`lib/resourceCache.ts`, `lib/internal/lifecycle.ts`", JSDoc names in `.d.ts` files). Markdown
closes the inline span at the first backtick inside it, so the rendered command is cut mid-pattern
and anything after it becomes prose. An extraction pass over the plan (`` `rg [^`]+` ``) then
evaluates a truncated command that matches nothing — the baseline reads as `0` and the DoD looks
satisfiable or unsatisfiable for the wrong reason. rg (Rust regex) accepts `\x60` for a literal
backtick, which keeps the span intact and the command byte-exact.

# Evidence

2026-12-10, authoring `plans/resource/audit/code/08-online-status-module.md`: the DoD pattern
``rg -n 'lib/resourceCache\.ts`, `lib/internal/lifecycle\.ts\)' …`` rendered broken and extracted as
`rg -n 'lib/resourceCache\.ts\` (truncated). Rewritten as
`rg -n 'lib/resourceCache\.ts\x60, \x60lib/internal/lifecycle\.ts\x60\)' packages/resource/resource-comparison.md`
→ 1 line today (the citation in `resource-comparison.md` §9 that the unit retargets). The same
escape works for a backtick inside a character class or an alternation; for a pattern that must
start with a backtick, `\x60` also avoids the shell quoting problems of a literal one.
