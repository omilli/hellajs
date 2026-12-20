---
title: "Exclude bash -c and rg from the shared-carrier ps guard, then poll until the sibling gate exits"
description: "Before `vp run coverage`, `vp run bundle`, or a scoped `vp test` in a whole-set carrier worktree, run `ps -eo pid,args | rg -e 'vp (test|run)|vitest|bundle\\.ts|coverage\\.ts' | rg -v -e 'rg ' -e 'bash -c'`: a surviving `node ./node_modules/.bin/vp run lint|test` row is a live sibling's gate (the caller's own `bash -c` wrapper carries the whole command text and matches any pattern it spells), so wait in a bounded 10 s poll loop (a lint pass clears in about 30 s) before running your own gate."
tags: [worktree, shared-carrier, ps, live-sibling, gate, lint, coverage, bash-c, self-match, worker]
confirmed: 2026-12-20
---
# Why

The worker skill requires a `ps` check for a foreign `vp test`/`vp run`/`vitest`/`bundle.ts` before any dist-mutating command in a shared carrier, but spells no command. The harness runs each command through `/bin/bash -c cd <worktree> && <command>`, and that wrapper's args hold the full command text, so an unfiltered `ps | rg '<pattern>'` always matches the caller and reads as a foreign process (abort, or wait forever). The usual `rg -v 'rg '` idiom drops the wrapper only because the wrapper also spells `rg `; naming `bash -c` in the filter removes it on purpose. The guard matters because the sibling's `vp run coverage` rebuilds `dist/` from the same working tree: two concurrent gates make both readings non-attributable, and a gate started mid-sibling-edit bundles their half-applied hunks.

# Evidence

2026-12-20, whole-set carrier `../hellajs-wt/plans-resource-audit-code/` (branch `wt/plans-resource-audit-code`) with a sibling mid-unit. `readlink /proc/<pid>/cwd` over `/proc/[0-9]*` showed the harness shell as `/bin/bash -c cd /home/milli/dev/hellajs-wt/plans-resource-audit-code && ...` with the full command text. The guard `ps -eo pid,args | rg -e 'vp (test|run)|vitest|bundle\.ts|coverage\.ts' | rg -v 'rg '` printed `50508 node ./node_modules/.bin/vp run lint` (no `rg ` in that argv, a real sibling process) and the guarded `vp run lint` was skipped; a bounded `for i in 1..18; out=$(ps ...); [ -z "$out" ] && break; sleep 10; done` loop reported `waiting on: 55556 node ./node_modules/.bin/vp run lint` then `clear after 3 checks`, after which the guard's own `vp run lint` exited 0 (`Found 0 errors and 23 warnings in 990 files`).
