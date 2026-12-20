---
title: Predict a drifted base's merge read-only with merge-tree over a dangling carrier commit
description: 'When `git rev-list --count HEAD..v2` turns non-zero AFTER a unit executed in a shared carrier worktree, do not re-provision blindly: snapshot the carrier''s full state (staged + unstaged) through a temporary index (`GIT_INDEX_FILE=<gitignored path> git read-tree HEAD`, then `git add -A`, `git write-tree`) into a dangling `git commit-tree <tree> -p HEAD`, run `git merge-tree --write-tree --name-only v2 <commit>` (exit 1 lists each conflicting file; the resulting tree''s blobs carry the conflict markers), and materialize the resolved merged files only to run the gates before reverting byte-exact — no branch moves, no `clean`/`new`, nothing survives in the working tree.'
tags: [discovery, worktree, base-drift, merge-tree, dangling-commit, temp-index, shared-carrier, conflict, verification, worker]
confirmed: 2026-12-17
---

# Why

The worker skill's base-drift rule (re-provision from the updated base) is written for drift
found before execution. Found after execution, re-provisioning means `clean` on a carrier that
still holds sibling units' staged deltas and open ticks, for a base commit that may not touch
`lib/` at all. The simulation names the real conflicts, proves which side owns them (run it
once against the real index's tree — sibling work only — and once against the full state), and
lets the resolution be gate-verified before the merge runner sees it. Boundary: a base commit
touching `packages/*/lib` still needs the re-provision (stale `dist/`, lying probes); the
simulation is for deltas confined to tests, docs, and config.

# Evidence

2026-12-16, a whole-set carrier worktree cut from `v2` at `a127fcb8`: drift read 0 at entry and
1 at delivery (`5c1f822a`, touching three `packages/dom/tests` files,
`packages/dom/AGENTS.md`, docs, and `memory/`).

- `git write-tree` on the real index (staged work only) + `git commit-tree <tree> -p HEAD`, then
  `git merge-tree --write-tree --name-only v2 <commit>`: exit 0 — the sibling deltas merge clean.
- Temporary index under the gitignored `logs/`: `read-tree HEAD`, `add -A`, `write-tree` → tree
  `36b48793f41b`; `commit-tree` → `b18642696f40` (no ref); `merge-tree` exit 1 printing tree
  `da749a3213c9`, `packages/dom/tests/error.test.tsx`, `CONFLICT (content)`.
- `git show da749a3213c9:packages/dom/tests/error.test.tsx | rg -n -A9 '^<<<<<<<'`: the two
  import lines only (the base added `delay`/`Suspense`, the carrier's unit dropped
  `suppressConsole`).
- Resolved copies of the three base-touched test files written into the working tree:
  `vp run coverage dom` exit 0 (54 files, 524 tests), `vp run lint` exit 0 (0 errors, 23 foreign
  warnings); reverted with `cp` from backups, sha256 equal to the pre-probe hashes.
