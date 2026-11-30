---
title: Pass the session file to the feedback thread scan from a component worktree
description: "`node .agents/skills/feedback/scripts/scan.ts` with no args derives the session dir from process.cwd() (~/.pi/agent/sessions/--<cwd>--/), and a component worktree cwd has no session dir, so it exits 1 with \"no session dir for cwd\"; run it with \"$PI_SESSION_FILE\", the main-tree session path the harness exports."
tags: [feedback, scan, session, worktree, PI_SESSION_FILE]
confirmed: 2026-11-26
---

# Why

Every plan-file worker run executes inside `../hellajs-wt/<slug>/`, and its feedback step starts with the thread scan. The skill text documents only the bare invocation ("this thread's session"), which keys the session directory off the current working directory. A worktree cwd never matches the directory the session was recorded under, so the documented command fails at the end of every worktree run and the run either skips the scan or burns round-trips hunting for the file. The remedy is one argument.

# Evidence

2026-11-26, from inside a component worktree under `../hellajs-wt/`: `node .agents/skills/feedback/scripts/scan.ts` exited 1 with "no session dir for cwd: /home/milli/.pi/agent/sessions/--home-milli-dev-hellajs-wt-<slug>-- — pass a session file path" (slug elided). `node .agents/skills/feedback/scripts/scan.ts "$PI_SESSION_FILE"` exited 0 and printed the thread summary ("Entries 232 | assistant msgs 87"). Source: `sessionDir()` in `.agents/skills/feedback/scripts/scan.ts` builds the directory from `process.cwd()`; its header documents `Usage: node .agents/skills/feedback/scripts/scan.ts [session.jsonl] [--all]`. The harness exported `PI_SESSION_FILE` pointing at the session recorded under the main tree's cwd.
