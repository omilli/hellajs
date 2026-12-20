---
title: Prove a re-provision patch round-trips before clean
description: "Before `worktree.mjs clean` on a dirty shared worktree, stage everything, snapshot a backup commit (`write-tree` then `commit-tree -p HEAD` under a `refs/heads/wt-backup/<slug>` ref), and prove the baseline-relative patch is complete with a throwaway index (`GIT_INDEX_FILE=<scratch> git read-tree <baseline>` then `git apply --cached <patch>` then `git write-tree` must equal the backup tree); a changed file whose `<baseline>:<f>` blob equals `<tip>:<f>` re-applies onto the fresh cut with no 3-way fallback."
tags: [worker, worktree, re-provision, base-drift, clean, snapshot, git-apply, write-tree, parity]
confirmed: 2026-12-15
---

# Why

`worktree.mjs clean` runs `git worktree remove --force` with no dirty guard and
deletes the `wt/<slug>` branch. The worker skill's restore-parity check runs
only after `clean` + `new`, when the original worktree no longer exists, so an
incomplete snapshot is discovered too late to recover from the tree itself. Two
checks run while it still exists close that window. First, a commit object plus
a ref is a restore path that survives `clean` (the object store is shared with
the main repo; only `wt/<slug>` is deleted), and it is rename-safe where
`git apply -3` is rename-blind. Second, replaying the patch into a throwaway
index seeded from the baseline must rebuild the backup tree byte for byte; a
mismatch means the patch misses part of the delta (an ignored worker-authored
file, an unstaged edit) while recovery is still a `cp`.

Blob equality predicts the re-apply. `worktree.mjs diff` is baseline-relative,
so its preimage for every file is the old baseline's blob. When that blob equals
the new tip's blob for each changed file (`git rev-parse <baseline>:<f>` vs
`git rev-parse <tip>:<f>`; a new file is MISSING in both), the patch lands on
the fresh cut as a plain apply; any difference is a file that will need the
3-way fallback and deserves a look first.

`plans/` is gitignored, so neither the patch nor the backup commit carries plan
ticks: copy the plan-set folder aside separately and `diff -rq` it before
`clean`; `new` seeds the main tree's (unticked) copy, so re-copy the snapshot
over it after `new`.

# Evidence

2026-12-15, a whole-set component worktree under `../hellajs-wt/` holding two
delivered-but-unmerged units, base `v2` moved from `20694478` to `a127fcb8`
(three css-scoped commits; the only file they touched in the dom tests' import
graph was `utils/test-helpers.js`, an additive export).

- `git rev-list --count HEAD..v2` printed 3. For each of the 12 changed files
  the `<baseline>:<f>` and `v2:<f>` blob ids were identical (for example
  `packages/dom/AGENTS.md` `38036e85` on both sides); `foreach-keys.test.tsx`
  was MISSING in both.
- Snapshot: `worktree.mjs diff <slug>` (it runs `git add -A` itself) redirected
  to a file under the gitignored `.cache/` in the main tree, 79170 bytes,
  `git apply --numstat` listing 13 files. Then `git write-tree` followed by
  `git commit-tree <tree> -p HEAD` and
  `git update-ref refs/heads/wt-backup/<slug> <commit>` gave backup
  `e6029fca`; `git status --porcelain` showed 0 unstaged and 0 untracked.
- Round trip: `GIT_INDEX_FILE=<scratch> git read-tree <baseline> &&
  GIT_INDEX_FILE=<scratch> git apply --cached <patch> &&
  GIT_INDEX_FILE=<scratch> git write-tree` printed
  `21d3e6cfa9010367212f85260bcc18b1278fe547`, equal to
  `git rev-parse 'refs/heads/wt-backup/<slug>^{tree}'` and to the live
  `git write-tree`.
- Restore: `clean` + `new` run from the main tree (`new` reinstalled
  node_modules; examples need their own `npm install` again for type-aware
  lint). In the fresh worktree `git apply --check` exited 0, `git apply`
  exited 0, `git diff --cached --name-status <new baseline>` matched the
  pre-clean manifest (13 lines), every `:<f>` blob equaled
  `wt-backup/<slug>:<f>` (0 mismatches), and the plan folder re-copy passed
  `diff -rq`.
- Gates on the re-provisioned tree: `vp run coverage dom` exited 0
  (53 test files, 522 tests) and `vp run lint` exited 0.
