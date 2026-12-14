---
title: Sort lint logs before diffing a baseline against a final run
description: "`vp run lint` prints its oxlint warnings in a different order on every run, so a plain `diff` of a baseline log against a final log shows relocated warnings and exits 1; blank the timings, sort both logs, compare `rg -c -F 'eslint('` counts, and take the verdict from the gate's own exit status"
tags: [lint, oxlint, baseline, diff, warnings, ordering, verification, worktree]
confirmed: 2026-12-14
---

# Why

A green-baseline step captures `vp run lint` before the edits and the gate re-runs it after. The tempting check is `diff baseline.log final.log`. oxlint prints its warnings in an order that varies between runs (its summary line reports `8 threads`), and whichever warning lands first prints without the two-space indentation every later warning carries. A plain `diff` therefore exits 1 with well over a hundred changed lines that are all relocated copies of unchanged warnings, and the feedback thread scan records the bash call as a failed command. The finding set is unchanged. Blank the timing parentheses, sort both logs, then diff; compare `rg -c -F 'eslint(' <log>` for the count; and capture the exit status of `vp run lint` itself before any comparison command runs.

# Evidence

2026-12-14, a component worktree: two `./node_modules/.bin/vp run lint` runs (before and after a two-table docs edit) both exited 0 with `Found 0 errors and 24 warnings in 983 files` and `vp run: 3/3 successful`. `diff` of the two logs after `sed -E 's/\([0-9.]+s(, [0-9]+ threads)?\)//g'` exited 1 with about 170 changed lines, every one a moved copy of an unchanged warning. `diff <(sed ... baseline | sort) <(sed ... final | sort)` differed in two lines only: the same two warnings once printed as `! eslint(...)` and once as `  ! eslint(...)`. `rg -c 'eslint\(' <log>` printed 24 for both logs. Root `package.json` defines `lint` as `npx vp check && npm run lint:guards && npm run lint:structure`, so the exit status of `vp run lint` is the gate; a `diff` appended after it reports the log comparison, not the gate.
