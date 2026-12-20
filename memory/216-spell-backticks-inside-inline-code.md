---
title: Spell backticks inside inline-code rg patterns as x60 escapes
description: 'A plan DoD that embeds an rg command in an inline code span cannot carry a literal backtick — the span closes at the first backtick and the command becomes unextractable (a worker extracting fences gets a truncated pattern that matches nothing); spell every backtick in the pattern as the rg escape `\x60` instead — regex mode only: under `-F` those four characters are literal and the probe silently matches nothing, so a fixed-string probe takes its backtick from a shell printf substitution.'
tags: [plans, dod, rg, backtick, inline-code, markdown, extraction, fixed-strings]
confirmed: 2026-12-20
---

# Why

Plan contracts pin DoD probes as rg commands inside single-backtick inline code spans, and the
patterns often quote doc text that itself carries backticks (file citations such as
"`lib/resourceCache.ts`, `lib/internal/lifecycle.ts`", JSDoc names in `.d.ts` files). Markdown
closes the inline span at the first backtick inside it, so the rendered command is cut mid-pattern
and anything after it becomes prose. An extraction pass over the plan (`` `rg [^`]+` ``) then
evaluates a truncated command that matches nothing — the baseline reads as `0` and the DoD looks
satisfiable or unsatisfiable for the wrong reason. rg (Rust regex) accepts `\x60` for a literal
backtick, which keeps the span intact and the command byte-exact. The idiom is regex-mode
only: under `-F` (fixed strings) rg disables escapes, so `\x60` is four literal characters
there and a fixed-string probe written with it matches nothing, reading as a clean `0`. A
fixed-string probe carries the backtick through the shell instead — `"$(printf 'a\x60b')"`
holds a real backtick at run time and none in the written command.

# Evidence

2026-12-10, a DoD pattern quoting a doc citation of two backticked paths,
``rg -n 'lib/resourceCache\.ts`, `lib/internal/lifecycle\.ts\)' …``, rendered broken inside its
inline span and extracted as ``rg -n 'lib/resourceCache\.ts\`` (truncated). Rewritten as
`rg -n 'lib/resourceCache\.ts\x60, \x60lib/internal/lifecycle\.ts\x60\)' packages/resource/resource-comparison.md`
→ 1 line (re-run 2026-12-20: still 1 line, the polling paragraph). The same
escape works for a backtick inside a character class or an alternation; for a pattern that must
start with a backtick, `\x60` also avoids the shell quoting problems of a literal one.

2026-12-20, the regex-only limit (ripgrep 15.1.0): `printf 'a\x60b\n' | rg -c '\x60'` → `1`,
while `printf 'a\x60b\n' | rg -c -F '\x60'` → no match (exit 1). The shell form
`printf 'a\x60b\n' | rg -c -F "$(printf 'a\x60b')"` → `1`.
