---
title: "Exclude bash -c and rg from the shared-carrier ps guard, read each survivor's cwd, then poll only while it sits inside your carrier"
description: "Before `vp run coverage`, `vp run bundle`, or a scoped `vp test` in a component worktree, list the gate processes WITH their working directories in the same call (`for p in $(pgrep -f 'vp (test|run)|vitest|bundle\\.ts|coverage\\.ts'); do echo $p $(readlink /proc/$p/cwd) $(ps -o args= -p $p); done | rg -v -e 'bash -c' -e 'rg '`: the caller's own `bash -c` wrapper carries the whole command text and matches any pattern it spells, so it is dropped on purpose): a surviving row whose cwd is THIS worktree is a live sibling's gate — wait in a bounded 10 s poll loop (a lint pass clears in about 30 s) before running your own gate; a row whose cwd is another `hellajs-wt/<slug>/` or the main tree is a parallel component's gate on its own `dist/` — no wait, name it in the report. `ps` is host-wide and a sibling's lint lives about a minute: a cwd read in a later call finds nothing."
tags: [worktree, shared-carrier, ps, live-sibling, gate, lint, coverage, bash-c, self-match, cwd, parallel-components, worker]
confirmed: 2026-12-21
---
# Why

The worker skill requires a `ps` check for a foreign `vp test`/`vp run`/`vitest`/`bundle.ts` before any dist-mutating command in a shared carrier, but spells no command. The harness runs each command through `/bin/bash -c cd <worktree> && <command>`, and that wrapper's args hold the full command text, so an unfiltered `ps | rg '<pattern>'` always matches the caller and reads as a foreign process (abort, or wait forever). The usual `rg -v 'rg '` idiom drops the wrapper only because the wrapper also spells `rg `; naming `bash -c` in the filter removes it on purpose. The guard matters because the sibling's `vp run coverage` rebuilds `dist/` from the same working tree: two concurrent gates make both readings non-attributable, and a gate started mid-sibling-edit bundles their half-applied hunks.

`ps` lists the whole host, not the worktree. Orchestrated plan sets run sibling components in their own carriers at the same
time, and their `vp run lint` / `vp test` rows are indistinguishable by argv from a sibling inside yours. Reading every survivor
as in-carrier waits out a gate that never touched your `dist/` (up to the full bounded poll, per gate) and reports a live sibling
that is not there. The discriminator is the process's working directory, and it has to be read in the call that lists the row.
Corroborate in-carrier absence with the tree itself: `git status -sb` before and after the gates showing no row that is not yours.

# Evidence

2026-12-20, whole-set carrier `../hellajs-wt/plans-resource-audit-code/` (branch `wt/plans-resource-audit-code`) with a sibling mid-unit. `readlink /proc/<pid>/cwd` over `/proc/[0-9]*` showed the harness shell as `/bin/bash -c cd /home/milli/dev/hellajs-wt/plans-resource-audit-code && ...` with the full command text. The guard `ps -eo pid,args | rg -e 'vp (test|run)|vitest|bundle\.ts|coverage\.ts' | rg -v 'rg '` printed `50508 node ./node_modules/.bin/vp run lint` (no `rg ` in that argv, a real sibling process) and the guarded `vp run lint` was skipped; a bounded `for i in 1..18; out=$(ps ...); [ -z "$out" ] && break; sleep 10; done` loop reported `waiting on: 55556 node ./node_modules/.bin/vp run lint` then `clear after 3 checks`, after which the guard's own `vp run lint` exited 0 (`Found 0 errors and 23 warnings in 990 files`).

2026-12-21, a whole-set carrier `../hellajs-wt/<slug>/` (`HEAD` = `v2` `bfb9c83e`, drift 0) with no sibling inside it
(`git status -sb` before and after both gates: the earlier units' staged rows plus six unstaged test files, nothing else). The
guard at the head of the `vp run coverage router` call printed `milli 178966 ... Sl 00:05 0:00 node ./node_modules/.bin/vp run
lint`. A follow-up call 70 s later (`ps -o pid,ppid,lstart,etime,cmd -p 178966`, `readlink /proc/178966/cwd`) found neither the
process nor any `vp (run|test|check)|vitest|tsgolint|oxlint` row, so the cwd was never read and the attribution is by
elimination: `find ../hellajs-wt/<slug-a> ../hellajs-wt/<slug-b> -newermt '-4 minutes' -type f -not -path '*/node_modules/*'`
listed a `.doc-snippets/run-178888-*` scratch tree and edited docs under one sibling carrier (PIDs adjacent to 178966) and a new
`memory/` entry under the other. Both gates ran clean on the carrier's own tree (`vp run coverage router` exit 0, 28 files /
279 tests; `vp run lint` exit 0, 0 errors / 23 warnings).
