---
title: "Run the Discrimination rule tests-first in a shared carrier: bundle the pre-fix source before applying the fix"
description: "When a DoD requires a bug-encoding scenario to fail against the pre-fix bundle, write the test before the fix: `node ./scripts/bundle.ts <pkg> --quiet && rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/<pkg>/tests/<file>.test.ts` on the unfixed source (exit 1 is the discrimination), then apply the fix, rebuild, re-run (exit 0) and cite both exits; no `git stash` (one stack shared with the main tree, and it yanks sibling hunks) and no reverse-and-reapply edit cycle."
tags: [tests, discrimination, shared-carrier, worktree, stash, pre-fix-bundle, worker, triage-form, vitest-cache]
confirmed: 2026-12-20
---
# Why

`guides/tests.md` §Test Coverage states the Discrimination rule as "stash the fix, rebuild the bundle, run the scenario, restore (expected fail → pass)", and the worker skill's live-sibling paragraph restates it as reversing only the unit's own hunks and re-applying them. Both forms assume the fix exists first and then spend an extra edit cycle (and, for the stash form, risk the user's global stash stack and a sibling's unstaged hunks) to reach the pre-fix bundle. Writing the test first reaches it with zero reversals: the working tree is already the pre-fix state, one explicit bundle makes `dist/` match it, and the fix lands afterward as the single edit it is.

# Evidence

2026-12-20, whole-set carrier `../hellajs-wt/plans-resource-audit-code/` holding sibling deltas in the same package. Four bug-encoding tests appended to `packages/resource/tests/keep-previous-data.test.ts` before the one-hunk fix in `packages/resource/lib/resource.ts`: `node ./scripts/bundle.ts resource --quiet && rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/resource/tests/keep-previous-data.test.ts` exited 1 with `Tests 2 failed | 6 passed (8)` and `AssertionError: expected undefined to be 'User 1'`; after the fix the same command exited 0 with `Tests 8 passed (8)`. `git --no-pager stash list` in that worktree printed five pre-existing entries starting `stash@{0}: On v2: merge:plans-dom-audit-tests main skill edits`, so a blind `stash pop` would have applied foreign work.
