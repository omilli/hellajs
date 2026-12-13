---
title: Put worktree scratch scripts in gitignored dirs; worktree.mjs stages untracked files via git add -A
description: "Both worktree.mjs diff and worktree.mjs commit run git add -A (without -f), staging any untracked non-gitignored file into the component delta; keep throwaway driver scripts inside a gitignored worktree directory (.cache/ or .plans-runner/) rather than in tracked paths, the main tree, or /tmp/."
tags: [worktree, diff, commit, git-add-A, untracked, scratch, gitignore, merge]
confirmed: 2026-12-13
---
# Why

Both `worktree.mjs diff` (`baselineDiff`) and `worktree.mjs commit` (`commandCommit`, invoked by the `merge` skill) run `git -C <wt> add -A` inside the worktree, and `commandCommit` resets only the carried plan folder afterward. Any untracked, non-gitignored transform or helper script left in the worktree gets staged into the component delta and committed on merge.

Placing the script outside the worktree is also ruled out: `AGENTS.md` (§Core rules) forbids wandering outside the repo/file system (e.g. `/tmp/`), and `.agents/skills/worker/SKILL.md` (Step 1½) forbids main-tree writes from a worktree step. Because `worktree.mjs` runs `git add -A` without `-f`, a scratch script inside a gitignored directory of the worktree (`.cache/` or `.plans-runner/`) stays inside the worktree and repo while remaining invisible to `worktree.mjs diff`, `worktree.mjs commit`, and `worktree.mjs status`. Remove the scratch script after use.

# Evidence

- `.agents/skills/worker/scripts/worktree.mjs`: `baselineDiff` runs `git(["-C", wtPath(slug), "add", "-A"])` before `git diff <baseline>`; `commandCommit` runs `git(["-C", path, "reset", "--soft", baseline])`, `git(["-C", path, "add", "-A"])`, resets only the carried plan folder (`git(["-C", path, "reset", "-q", "--", plans])`), and runs `git commit` — neither passes `-f`. `commandStatus` runs `git status --porcelain`.
- `.agents/skills/merge/SKILL.md` (Step 2): commits the component delta via `worktree.mjs commit <slug> -m "<message>"` and applies it with `git cherry-pick <sha>`.
- `AGENTS.md` (§Core rules) forbids wandering outside the file system (e.g. `/tmp/`); `.agents/skills/worker/SKILL.md` (Step 1½) marks any main-tree write from a worktree step as pollution.
- `.gitignore` and `vite.config.ts`: `git check-ignore -v .cache/sweep.py .plans-runner/sweep.py` confirms both directories are gitignored; both appear in `vite.config.ts` `lint.ignorePatterns` (and `.plans-runner/**` also in `fmt.ignorePatterns`), and `guides/docs.md` uses gitignored `.cache/` for scratch execution files.
