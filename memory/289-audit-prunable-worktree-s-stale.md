---
title: Audit a prunable worktree's stale index before `git worktree prune`
description: "A worktree directory under `../hellajs-wt/` removed by hand leaves a prunable registration: `git worktree list` marks it `prunable`; `worktree.mjs list` reports it on stderr as skipped (`commandList` guards the `prunable` line; an older copy of the script aborts with exit 128 `cannot change to '.../hellajs-wt/<slug>'` and takes the merge runner's queue derivation down with it); `worktree.mjs new <slug>` refuses that slug while `refs/heads/wt/<slug>` survives, and `clean` cannot help because it needs the directory. The cure is `git worktree prune` (plus `git branch -D wt/<slug>` for a protocol slug), but the prune also deletes `.git/worktrees/<slug>/index` — the only pointer to blobs staged but never committed before the directory vanished. Audit first: `GIT_INDEX_FILE=.git/worktrees/<slug>/index git diff-index --cached --stat <branch-tip>`; per listed file, `git log <main-branch> --format=%h -1 --find-object=<blob> -- <path>` tells whether that exact content already landed (a renumbered memory entry reads as missing — diff the body). Rescue anything unlanded (patch to a gitignored `.cache/` path, or a hooks-free backup commit) before pruning."
tags: [worktree, worktree.mjs, prunable, prune, hellajs-wt, staged-index, git-worktree, merge-runner, list, new-refuses, re-provision, exit-128, cannot-change-to, diff-index, find-object]
confirmed: 2026-12-20
---

# Why

`worktree.mjs list` is the documented read-only probe for `../hellajs-wt/` and the merge runner's
queue source (`runMerge` stops before deriving anything when it fails). A registration goes stale
whenever a worktree directory is deleted by hand: `worktree.mjs clean` prunes, a hand deletion
does not, and throwaway `scratch/*` worktrees parked under the protocol root are the usual
source. The merge runner spawns the script with piped stdio and keeps only stdout, so the skip
warning is invisible there — run `worktree.mjs list` directly to see it.

The prune is the cure but not a no-op. The admin dir `.git/worktrees/<slug>/` keeps the
worktree's index, the only pointer to any blob staged but never committed before the directory
vanished; the prune deletes it and leaves the blobs dangling for gc. Auditing the index first
turns an irreversible prune into a verified one. The branch ref is never touched by the prune,
so the worktree itself stays reconstructable with `git worktree add`.

A hand-deleted protocol worktree also wedges re-provisioning: `commandNew` refuses while
`refs/heads/wt/<slug>` exists, and `clean` fails first on the missing directory. Recovery is
prune, `git branch -D wt/<slug>`, then `new`.

# Evidence

Confirmed 2026-12-20. `bun .agents/skills/worker/scripts/worktree.mjs list` exited 1 with
`fatal: cannot change to '.../hellajs-wt/<slug>': No such file or directory` while
`git worktree list` marked the entry `prunable`; `pi/merge/run.ts` `runMerge` logs
`merge: worktree.mjs list failed` and returns 1 on a null inventory. Source:
`.agents/skills/worker/scripts/worktree.mjs` `commandList` — the `prunable` skip guard,
discriminated with a throwaway `git worktree add --no-checkout` worktree whose directory was
then removed: exit 0, both live entries on stdout, the warning alone on stderr, and
`bun pi/merge.ts <set> --dry-run` derived the queue with the probe still registered (the same
probe exited 1 without the guard). `scripts/utils/exec.ts` `execCommand` —
`stdio: ["pipe", "pipe", "pipe"]`; `pi/agent/worktree.ts` `worktreeScript` returns only
`result.stdout`.

Stale-index audit: `GIT_INDEX_FILE=.git/worktrees/<slug>/index git diff-index --cached --stat
<tip>` listed 18 staged files; `git log v2 --format=%h -1 --find-object=<blob> -- <path>` showed
16 landed verbatim and 2 present under renumbered names (identical bodies). `git worktree
prune -v` removed only the admin dir and kept the branch ref.
