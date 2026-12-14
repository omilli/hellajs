---
title: Put worktree capture logs under .cache/, never as root-level .cache-*.log files
description: ".gitignore lists the directory `.cache`, not a prefix: a root-level `.cache-<name>.log` capture file in a component worktree is NOT ignored, and `worktree.mjs diff`/`commit` run `git add -A`, so it lands in the component delta. Write captures to `.cache/<name>.log` (mkdir -p first) or confirm with `git check-ignore -v <file>` before any diff/commit."
tags: [worktree, gitignore, cache, logs, diff, commit, git-add-A, scratch, merge]
confirmed: 2026-12-13
---

# Why

A worker run captures multi-second gate output (coverage, lint, scoped test runs) to a file once and re-reads it with `rg`. Naming those captures `.cache-coverage.log` at the worktree root reads as ignored and is not: the ignore entry is the bare directory name `.cache`, which git matches as the path `.cache/` only. The file shows as untracked, and because `.agents/skills/worker/scripts/worktree.mjs` stages with `git add -A` (no `-f`, but untracked non-ignored files are exactly what `-A` picks up) in both `baselineDiff` (`diff`) and `commandCommit` (`commit`, the merge runner's path), every stray capture becomes component delta and ships in the merge commit. The near-miss is silent: `status` prints a dirty summary that looks like real work, and the merge skill commits the delta without inspecting untracked scratch.

# Evidence

2026-12-13, component worktree seeded by `worktree.mjs new`: four capture files written as `.cache-baseline-coverage.log`, `.cache-baseline-lint.log`, `.cache-prefix-run.log`, `.cache-postfix-run.log` at the worktree root. `git check-ignore -q .cache-baseline-coverage.log` exited 1 (NOT ignored) for each, while `git check-ignore -v .cache/scratch.mts` printed `.gitignore:39:.cache`. `git status --porcelain --untracked-files=all` listed none only after `mkdir -p .cache && mv .cache-*.log .cache/`. `.gitignore` lines 36-41: the `# caches` block carries `.eslintcache`, `.cache`, `.astro`, `*.tsbuildinfo` as whole-path entries. `scripts/coverage.ts` and `vp run lint` are the gates whose output is worth capturing; `rg` over a file beats re-running either to recover a filtered view.
