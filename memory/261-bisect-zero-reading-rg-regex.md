---
title: Bisect a zero-reading rg-regex DoD against the delta's verbatim text
description: "A plan DoD of the form `rg ... | rg -c '<regex>'` prints 1 (baseline 0) can carry a malformed regex (e.g. a tail `\\}\\)\"` spelling `})\"` where the delta's own transcribed body ends `}\")`); its baseline reading is vacuously consistent, so the defect surfaces only post-edit as a 0. When the edited text matches the delta verbatim, run an `-F` control with the literal expected text and bisect the regex from its tail: the regex is the defect, not the implementation. Tick against the stated invariant with the corrected probe (baseline 0 on the pre-unit copy, N post-edit) and route the regex to `plan` as a factual fix."
tags: [dod, rg, regex, probe, worker, plan, tick, invariant, vacuous-baseline, fixed-string, css, tests]
confirmed: 2026-12-15
---

# Why

A removal probe (`prints nothing (baseline N)`) is checked at authoring by its baseline
reading; an addition probe (`prints N (baseline 0)`) is checked the same way, and a malformed
regex returns 0 there too, so the authoring-time dry run cannot tell a correct regex from one
that can never match. The defect surfaces only after the edit, when the probe still reads 0
against a body that matches the contract's delta byte for byte. Read literally, that reads as a
wrong premise or a wrong implementation, and either sends the unit back unticked (an unattended
run fails) for a one-character defect in the probe. The discriminator is the delta's own
verbatim text: the body was transcribed from it, so a regex that cannot match the transcription
is the defect. A fixed-string `-F` control with the literal expected text isolates this in one
command; trimming the regex from its tail locates the bad escape.

# Evidence

2026-12-15, `packages/css/tests/vars-remove.test.ts`, test "unknown input is a no-op" rewritten
to end `expect(getStylesheet("hella-vars")).toBe(":root{--a:1}");`. The contract's probe
`rg -n -A6 'test\("unknown input is a no-op"' <file> | rg -c 'toBe\(":root\{--a:1\}\)"'` printed
nothing (exit 1) both before and after the edit. Bisect against the file with `rg -c -e`:
`toBe\(":root\{--a:1\}"` printed 1; `a:1\}\)"` printed nothing; `toBe\(":root[{]--a:1[}]"` printed
1; `rg -c -F 'toBe(":root{--a:1}")'` printed 1. The regex tail `\}\)"` spells `})"` where the
text is `}")`. Corrected-probe baseline on the pre-unit copy
(`git show :packages/css/tests/vars-remove.test.ts | rg -n -A6 'test\("unknown input is a no-op"' | rg -c -F 'toBe(":root{--a:1}")'`)
printed nothing (exit 1); post-edit it printed 1. Ticked against the invariant (the no-op test
asserts the exact `:root{--a:1}` sheet once, baseline none) with both probes and both readings
cited; the regex routed to `plan` as a factual fix.
