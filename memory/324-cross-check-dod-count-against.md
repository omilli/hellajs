---
title: Cross-check a DoD count against the contract's own Evidence arithmetic and a DoD regex against the string a sibling DoD mandates
description: "Before editing, re-derive every DoD count from the contract's own Evidence baseline minus exactly what this unit's delta removes, and run every DoD regex against the verbatim text a sibling DoD mandates; when the gloss disagrees but the stated invariant holds under a corrected probe on both the pre-unit blob and the post-edit file, tick against the invariant, disclose the gloss on the tick, and route the gloss to `plan` as a factual fix."
tags: [dod, gloss, count, regex, rg, evidence, invariant, worker, plan, tick, git-show]
confirmed: 2026-12-21
---

# Why

A count DoD quotes a post-state number and a regex DoD quotes a pattern; both are authored before the delta exists, so each can contradict the contract it belongs to. A count gloss that forgets one survivor (naming one factory when the Evidence baseline lists two) and a regex that cannot match the sentence a sibling DoD fixes verbatim (a pattern requiring a closing backtick against a mandated `name(arg)` form) both surface only at verification, where the reading disagrees with the contract and the worker must choose between a mis-tick and a hand-back. Both leave what is verified unambiguous, so neither justifies failing the unit; a reading that disagrees with a faithful implementation is a contract defect to disclose, not an implementation gap to chase.

# Evidence

2026-12-21, `packages/store/tests` helper extraction, two probes in one verification pass. `rg -c -U 'const read = vi\.fn\(' packages/store/tests -g 'persist*.test.ts'` read `persist.test.ts: 2` where the DoD said `1`: the same contract's Evidence line decomposed the baseline `9` as two adaptor factories plus seven hand-built test triplets, and the delta converted only the seven (`9 - 7 = 2`); `rg -n` placed both survivors inside the factories (`const read = vi.fn(() => stored)` under `createAdaptor`, `const read = vi.fn(() => promise)` under `deferredAdaptor`), the paired `rg -c -F 'Object.assign(createAdaptor('` probe read `7`, and the pre-unit blobs (`git show HEAD:<file>` and `git show :<file>`) both read `9`. `rg -c '\x60effectRuns\x60' packages/store/AGENTS.md` read `1` where the DoD said `2`: the sibling DoD's fixed-string probe mandates the sentence `Track effect runs through `effectRuns(read)` in `tests/helpers.ts``, where a paren, not a backtick, follows the name, so the regex can only ever match the helper-list line. The invariant-form probe `rg -c '\x60effectRuns(\x60|\()'` read nothing on `git show HEAD:packages/store/AGENTS.md` and `2` after the edit. Both items were ticked against their stated invariants with the readings disclosed and the glosses routed to `plan`.
