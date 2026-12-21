---
title: Strip a plan fence's list-continuation indent before byte-comparing the landed block
description: "A delta fence nested under a plan bullet or numbered item carries the list's continuation indent (two spaces per level) on every line; strip it per line before an `in file` / byte-equality check, and fold the trailing commas oxfmt adds when it breaks a call's argument list or expands an object literal (`,)` / `,]` / `,}`), or a correctly landed block reads as a mismatch"
tags: [worker, plan, fence, verbatim, byte-compare, probe, indent, oxfmt, trailing-comma, contract-consistency]
confirmed: 2026-12-21
---

# Why

A plan contract's fenced delta is often nested inside a list item (a `Files:` bullet, a
numbered delta step), and Markdown keeps such a fence aligned by indenting every content line
with the list's continuation indent. The landed source has its own indentation (a test inside
two `describe` levels sits at four spaces). A byte comparison that forgets either side prints
`False` for a block that landed verbatim. Read literally, that false mismatch is a contract
violation: the consistency gate leaves the box unticked or returns a correct unit to `plan`,
failing an unattended run whose only defect is a probe.

Formatting is a second source of false mismatch. oxfmt (Prettier-compatible) reflows a long
`test.each([...])(title, async (a, b) => { ... })` call into broken arguments and then
terminates the arrow argument with `},` before `);`; it also expands a trailing object literal
to one member per line with a comma after the last member. Neither comma is in the plan fence,
so a whitespace-only normalization still prints no match for a block that landed verbatim.

The strip presupposes a nested fence. A blank line between the list item and its fence ends the list (a delta that ends `→ exactly:` and then opens the fence on its own line), so that fence sits at column 0 and its lines carry only their own code indentation; stripping the list indent there removes real characters from every nested line, and the diff shows each one shorter by exactly the strip. Compare with no strip first and strip only when the fence's first line is indented; a test over every line is no nesting test, because code indents.

# Evidence

2026-12-20, a test-only contract executed in a component worktree. The ```ts delta under a
bullet was indented two spaces per line; the landed test sat at four. A Python check that
stripped two spaces from the fence lines and four from the source lines printed
`VERBATIM MATCH: True` over 29 lines. A second check on a ```text before/after pair kept the
two-space indent (`[l for l in block.split('\n') if l.strip()]`) and printed
`after-text present verbatim: False | count: 0` for a string that `rg -o -F` found once in the
file; the same check with `.strip()` printed `True | count: 1`. Compare on stripped lines when
the artifact is a single-line fragment, and on equally re-indented lines when it is a block.

2026-12-20, five `test.each` fences under numbered deltas, each landed verbatim and formatted
with `vp fmt <path>`. `re.sub(r"\s+", "", text)` on both sides matched two blocks; folding`,)`
and `,]` raised it to four; the fifth differed by the `,}` after the last member of an options
object the formatter had expanded (`staleTime: given,` before `}`) and matched once `,}` was
folded too. Normalize with whitespace removed, then repeat
`s.replace(",)", ")").replace(",]", "]").replace(",}", "}")` until stable.

2026-12-21, a contract whose delta read `block body** → exactly:`, a blank line, then the fence. A compare that stripped three spaces from every fence line starting with three printed `VERBATIM MATCH: False`, each differing line shorter by exactly three; the same compare with no strip printed `VERBATIM MATCH: True` over 40 lines. The nesting test over all lines had read True on the code's own indentation.
