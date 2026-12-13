---
title: Trust fd's printed matches, never its exit code
description: Default fd exits 0 whether or not a pattern matched, so probes without -q/--quiet/--has-results must read printed lines, not $?.
tags: [discovery, fd, exit-codes, probes, file-lookup]
confirmed: 2026-12-12
---
# Why

Unlike `rg` (which exits 1 on zero matches), default `fd` exits 0 whether it finds matches or prints nothing. Reading `$?` after a plain `fd` probe — such as a basename-collision check before creating a new test file — cannot distinguish "no results" from "results found" and can misjudge a hit or miss. For plain `fd`, stdout lines are the signal (empty output means no match); exit 1 only signals an error (invalid search path or bad regex) unless `-q` / `--quiet` (alias `--has-results`) is passed, which suppresses stdout and exits 0 on >= 1 match or 1 on zero matches.

# Evidence

2026-12-12, `fd 10.4.2` from the repo root:
- Default mode exits 0 with or without matches: `fd 'zzz-nonexistent-xyz' packages/` printed nothing and exited 0; `fd 'tabs.test' packages/` printed `packages/headless/tests/tabs.test.ts` and `packages/ui/tests/components/tabs/tabs.test.tsx` and exited 0; `fd 'toast' packages/` printed `packages/headless/docs/api/toast.mdx`, `packages/headless/lib/toast.tsx`, and `packages/headless/tests/toast.test.tsx` and exited 0.
- Quiet mode (`fd --help` `-q, --quiet` / `--has-results`) switches exit-code semantics while suppressing output: `fd -q 'zzz-nonexistent-xyz' packages/` exited 1; `fd -q 'tabs.test' packages/` exited 0 (same with `--has-results`).
- Errors still exit 1 in default mode: `fd 'foo' nonexistent-dir-xyz/` and `fd '[' packages/` printed `[fd error]` to stderr and exited 1.
- Running a known-present vs known-absent calibration pair remains a cheap check before trusting any plain-`fd` existence probe.
