---
title: Count multi-line rg matches with rg -c -U, never rg -n -U piped to wc -l
description: "Under rg's -U (multiline), -n prints every line a match spans, so `rg -n -U … | wc -l` reports 2 for one two-line match and 4 for two; `rg -c -U` counts matches (ripgrep 15.1.0: 1 and 2). Write a sweep DoD's baseline from `-c -U` (or `rg -l` for files), never from a line count over `-n -U` output — that doubles every multi-line baseline."
tags: [rg, multiline, count, baseline, sweep, dod]
confirmed: 2026-12-10
---

# Why

A sweep contract's DoD states a baseline count the worker must reproduce after the edit. When the
pattern is multi-line (`-U`), `rg -n` prints each line of a match, so piping it to `wc -l` counts
lines, not matches: a two-line match reads as 2, two matches as 4. Reading that number as a match
count doubles every multi-line baseline (an "orphaned JSDoc" probe `\*/\n/\*\*` over two `.d.ts`
files printed 4 lines for exactly two matches), which makes a "prints nothing / prints N" DoD
unsatisfiable or trivially satisfied, depending on direction. `rg -c` under `-U` is the match
counter: it prints one number per file, one per match.

# Evidence

2026-12-10, ripgrep 15.1.0, `packages/resource/lib/resource.ts`: `rg -c -U 'const shared = await
promise;\n\s+handleSuccess\(shared\);'` → `1` while `rg -n -U '<same>' | wc -l` → 2 (one two-line
match); `packages/resource/lib/internal/lifecycle.ts`: `rg -c -U 'setup: \(\) => void;\n  clear:
\(\) => void;'` → `2` while `rg -n -U | wc -l` → 4 (two matches). Re-run of the earlier dom probe
that motivated the reversed claim: `rg -c -U '\*/\n/\*\*' packages/dom/lib/types` → `1` in
`nodes.d.ts` and `1` in `attributes.d.ts` (two matches), `rg -n -U '<same>' | wc -l` → 4 lines,
`rg -o -U '<same>' | wc -l` → 4 lines (each match spans two). The reversed claim came from
measuring lines with `wc -l` over `-n -U` output and inferring `-c`'s behavior from it; `-c -U`
counts matches. Use `rg -l` for "which files", `rg -c -U` for "how many matches".
