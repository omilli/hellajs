---
title: Key plan DoD lines by number and a plain needle when ticking by script
description: "when flipping a plan file's `- [ ]` boxes with a python heredoc, key each target by line number plus a plain-substring needle free of backticks, brackets, apostrophes, and regex escapes, validate every target before mutating, and run the heredoc alone or last in the call; a prefix rebuilt from the DoD's markdown aborted three runs in a row, each masked from the feedback scan by later commands in the `;` chain"
tags: [plans, dod, tick, python, heredoc, worker, backticks, exit-status, feedback-scan]
confirmed: 2026-12-14
---

# Why

Plan DoD lines are markdown: inline code spans full of backticks, apostrophes, and regex escapes such as `\(` and `\[`. A script that finds a target line by rebuilding that text as a Python string literal gets the quoting wrong one character at a time, and every wrong key aborts the whole script with an AssertionError before it writes, one round-trip per attempt. Inside a `;`-chained bash call the heredoc's exit 1 is then masked by the later `sed` or `echo`, so the call exits 0 and the feedback thread scan records no failed command. A line number plus a needle that is a plain substring occurring exactly once in that line has no quoting hazard, and validating every target before mutating keeps one bad needle from leaving a half-ticked file.

# Evidence

2026-12-14, flipping a ten-item Docs DoD list in a plan file with `python3 - <<'PY'`. Three runs aborted on rebuilt prefixes: one put a backtick after `-e` where the line had none, one spelled the backtick-free word `fence's` with a backtick, one searched an unescaped `/reference/core/effect)` where the line carries `\)`. Each ran inside a `;`-chained call whose trailing `sed` and `echo` exited 0; `node .agents/skills/feedback/scripts/scan.ts "$PI_SESSION_FILE"` afterwards reported `Failed commands (1)`, an unrelated `ls`. The fourth run keyed each line by number and a plain needle (`'Create effect'`, `'scope.mdx'`, `'with (scope|entry|nodeAt)'`), asserted `line.startswith('- [ ] ')` and `line.count(needle) == 1` for every target, then mutated, and wrote ten `[x]` boxes in one pass with `out.count('[ ]') == 0` as the post-condition.

Two residual needle hazards the plain-substring rule alone does not close, both hit on 2026-12-14
(two more aborts, each caught pre-write by the validate-before-mutate guard): a needle that is a
valid identifier can still miss a DoD line that regex-escapes it (`signal(10)` finds nothing in
`signal\(10\)` — choose an unescaped fragment such as `prints 1, `), and a needle that is unique
in the file can still occur twice on the one DoD line when the line names the token in both of its
patterns (`const canary` in `rg -c 'const canary = \(\(\) =>'` and `rg -c 'const canary = await`:
the `count == 1` assert refuses it — pick the fragment that distinguishes them, `await \(async`).
Read the line first (`rg -n` it) and choose the needle from what is actually printed, not from
the DoD's prose name for it.
