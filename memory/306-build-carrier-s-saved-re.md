---
title: "Build a carrier's saved re-entry patch from the carrier's own tree, never from the main tree's copy of the file"
description: "A patch saved under gitignored `.cache/` to speed a handed-back unit's re-run must be the diff from the carrier's CURRENT file, with the unit's deltas applied to that copy: a post-state built from the main-tree copy of the same file (blob-identical to the unit's own baseline) silently reverses every sibling delta already landed in the carrier — a sibling's `jsx` to `tsx` retag came back as twelve `-```tsx`/`+```jsx` hunks — while `git apply --check` still reports clean, because the patch is by construction the diff from the carrier's state. Guards: `git diff --cached -- <file>` in the carrier names the sibling hunks before building; `rg '^[+-]\\x60{3}' <patch>` (or the sibling's own scanner on the patched result) must print nothing after."
tags: [worktree, shared-carrier, whole-set, re-entry, patch, scratch, sibling-delta, revert, git-apply, scanner]
confirmed: 2026-12-20
---

# Why

A whole-set carrier keeps executing sibling units while one unit sits handed back. By the time the
handed-back unit is re-planned, its own file may carry a sibling's landed delta (an info-string
retag, a moved section). The re-run shortcut — "the edits are saved as a patch in the carrier's
`.cache/`" — is only safe when the patch's post-state is derived from the carrier's copy. Deriving
it from the main-tree copy (the pre-set blob the plan's baselines were taken on) yields a patch
that applies cleanly and silently undoes the sibling's work: `git apply --check` passes because
the patch IS the diff from the carrier's state; nothing in the check compares the result with what
the sibling left. The regressed result then reads as the sibling's unit failing after it was
ticked.

# Evidence

2026-12-20, carrier of a whole-set slug holding five ticked sibling units. The handed-back unit's
page differed from the main-tree copy only by a sibling's twelve staged `` -```jsx `` /
`` +```tsx `` lines (`git diff --cached --stat -- packages/router/docs/patterns/routing.mdx`:
12 insertions, 12 deletions, all fence lines).

- Post-state built from the MAIN-tree copy plus the unit's deltas, then
  `diff -u --label a/<path> --label b/<path> <carrier page> <post-state>`: a 204-line patch,
  `git apply --check` clean, carrying the twelve fence reversions. The sibling's own scanner
  (`node .cache/audit-router-docs-langtags.mjs <post-state>`) printed six `jsx-with-ts` rows for
  that file.
- Post-state rebuilt from the CARRIER's copy plus the same deltas: a 100-line patch,
  `git apply --check` clean, `rg -c '^[+-]\x60{3}' <patch>` printed nothing, and the scanner
  printed `tags: {"tsx":12,"jsx":5}` and zero rows — the same as on the carrier's page.
- `.agents/skills/worker/scripts/worktree.mjs` `commandCommit` stages with `git add -A`, so a
  regressed file left in the carrier lands in the component's merge commit unchecked.
