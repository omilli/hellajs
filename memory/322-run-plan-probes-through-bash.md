---
title: "Run plan probes through bash, never sh or Python shell=True: dash leaves $'...\\x60...' escapes literal, so a removal probe silently reads as a pass"
description: "A plan DoD probe written as `rg -F -e $'...\\x60...'` depends on bash's ANSI-C quoting to turn \\x60 into a backtick; `/bin/sh` is dash here, and Python's `subprocess.run(cmd, shell=True)` uses `/bin/sh`, so under either the pattern keeps the four literal characters and the probe prints nothing. A removal DoD (\"prints nothing\") then reads as satisfied and an existence DoD (\"prints 1\") as unreachable, both for the wrong reason, with no error. Run every `$'...'` probe through bash (`bash -c`, or `subprocess.run(..., shell=True, executable=\"/bin/bash\")`), and cross-check each removal probe against its paired existence probe on the same tree before trusting a baseline."
tags: [plans, dod, probes, rg, bash, dash, sh, shell, subprocess, x60, fixed-strings]
confirmed: 2026-12-21
---

# Why

Plan contracts pin DoD probes that quote doc text carrying backticks, and the inline-code
idiom for a fixed-string (`rg -F`) probe is `$'...\x60...'`: bash's ANSI-C quoting decodes
`\x60` before rg sees it. That decoding is a bash feature. `/bin/sh` on this machine is a
symlink to dash, which has no `$'...'` form and passes `$'\x60'` through as the literal
characters `$`, `'`, `\x60`, `'`; Python's `subprocess.run(cmd, shell=True)` executes through
`/bin/sh`, so a scratch runner that extracts inline-code probes from a plan and shells them
out that way runs them under dash. Under dash the removal probe (`rg -c -F $'...' file`
"prints nothing") is satisfied by construction, and only its paired existence probe (`prints
1`) fails visibly; a worker who reads the removal probes first records a false baseline or a
false pass. Nothing errors: rg exits 1 for both a true no-match and a garbled pattern.

# Evidence

2026-12-21, a component worktree, running the inline-code `rg` probes of a docs nit-sweep
plan through a Python harness that used `subprocess.run(cmd, shell=True, capture_output=True)`.
`ls -la /bin/sh` printed `/bin/sh -> dash`. Under that harness, three probes whose plan
baselines were "1" printed nothing with exit 1: `rg -c -F $'Array, \x60Map\x60, and \x60Set\x60 values' packages/store/docs/concepts/state.mdx`, `rg -c -F $'Every Array, \x60Map\x60, or \x60Set\x60 value' packages/store/docs/api/store.mdx`, and the five-pattern `rg -n -e $'^- \x60store\x60: the store' ... packages/store/docs/api/*.mdx` (which printed 3 lines of an expected 8: only its one plain-quoted pattern matched). Switching the harness to `subprocess.run(cmd, shell=True, executable="/bin/bash", ...)` and re-running the same extracted commands printed `1`, `1`, and the full 8 lines. Probes written with plain single-quoted regex patterns (`rg -c -e '^- \*\*\x60T\x60\*\*:'`) were unaffected under both shells, because there rg itself decodes `\x60`.
