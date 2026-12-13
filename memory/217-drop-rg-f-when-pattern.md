---
title: Drop rg -F when a pattern spells backticks as x60
description: "The backtick escape \\x60 only works in rg's regex mode — with -F (fixed strings) rg searches for the four literal characters backslash-x-6-0 and the probe silently matches nothing; a pattern that spells a backtick as \\x60 must drop -F and escape the regex metacharacters (parens, dots, braces, dollar) instead."
tags: [rg, fixed-strings, backtick, escape, plans, dod, probes]
confirmed: 2026-12-10
---

# Why

Plan DoD probes quote test bodies that contain template literals, so their patterns carry
backticks spelled as the rg escape `\x60` (the inline-code-span idiom). rg decodes `\x60`
only while compiling a regex: under `-F`/`--fixed-strings` the pattern is byte-literal, so
`\x60` never matches a backtick and the probe prints nothing. Read as a baseline of `0`, a
removal DoD then looks already satisfied and an existence DoD unsatisfiable — both for the
wrong reason, and nothing errors. The same applies to `\x27` and every other `\xHH` escape.

# Evidence

2026-12-10, resource tests-audit plan probes: `rg -c -F 'vi\.fn\(\(\) => delay\(\x60data-\$\{fetcher\.mock\.calls\.length\}\x60\)\)' packages/resource/tests` printed nothing, while the regex form of the same pattern, `rg -c 'vi\.fn\(\(\) => delay\(\x60data-\$\{fetcher\.mock\.calls\.length\}\x60\)\)' packages/resource/tests`, printed `offline-pausing.test.ts:5` and `reconnect.test.ts:4` (the expected baseline). Running every pinned probe from the plan text before handoff is what exposed the five `-F` + `\x60` probes.
