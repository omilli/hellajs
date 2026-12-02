---
title: "The worktree baseline is a parentless seed commit off the branch; never git-log baseline..HEAD"
description: "worktree.mjs records a `baseline=` hash that is a parentless `hellajs-wt seed: <slug>` snapshot commit, not an ancestor of the wt branch, so `git log <baseline>..HEAD` prints the repository's entire history (2600 lines, 50KB); use `git rev-list --count HEAD..<base-branch>` for base drift and `worktree.mjs diff <slug>` for the component delta."
tags: [worktree, worktree-mjs, baseline, seed, git-log, drift, merge-base, worker, context]
confirmed: 2026-12-02
---

# Why

`bun .agents/skills/worker/scripts/worktree.mjs status <slug>` prints `baseline=<sha>`. That sha is the post-seed snapshot commit the seed wrote (message `hellajs-wt seed: <slug>`, no parents) so that `diff` and `commit` can be baseline-relative. It is not on the `wt/<slug>` branch: `git merge-base --is-ancestor <baseline> HEAD` exits 1, and `git log --oneline <baseline>..HEAD` (which lists commits reachable from HEAD but not from the baseline) returns every commit in the repository. A worker reading that output cannot tell "zero drift" from "the whole history", and the dump costs about 50KB of context. The base-drift question the worker skill asks is answered by `git rev-list --count HEAD..<base-branch>` (0 means the base branch has no commit the worktree lacks) plus `git merge-base HEAD <base-branch>` equal to HEAD; the component's own delta is `worktree.mjs diff <slug>`.

# Evidence

2026-12-02, worktree `../hellajs-wt/plans-code-examples` (branch `wt/plans-code-examples`, base `v2`): `worktree.mjs status` printed `baseline=0b5a649fbc688972b5c923ef3187bc493ec9f731`; `git show --no-patch --format='%H %s' 0b5a649` printed `hellajs-wt seed: plans-code-examples` with an empty `%P` (no parents); `git merge-base --is-ancestor 0b5a649 HEAD` exited 1; `git log --oneline 0b5a649..HEAD` printed 2603 lines; `git rev-list --count HEAD..v2` printed 0 and `git merge-base HEAD v2` printed HEAD's own sha. The seed commit is written by `.agents/skills/worker/scripts/worktree.mjs` (`BASELINE_FILE = "hellajs-baseline"`, `readBaseline`, `baselineDiff`), whose header documents that `diff`/`commit` are baseline-relative.
