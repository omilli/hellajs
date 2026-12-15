---
title: Separate a wrong plan path from base drift with a two-path pickaxe
description: "When a plan's Files bullet or rg DoD names a file that does not hold its symbol (`removeKeyframes` cited under `packages/css/lib/keyframes.ts` while `export function removeKeyframes` lives in `packages/css/lib/removeKeyframes.ts`), run `git log -S'<declaration>' -- <named file> <real file>`: base drift shows a commit that removed the declaration from the named file, an authoring slip shows only the creation commit in the real file, so the worker drift clause (which cites the commits that moved the constant) does not apply and the case is a contract-pointer defect to route to `plan`, not a constant to tick past."
tags: [plans, dod, worker, path, pickaxe, drift, files-bullet, keyframes, css]
confirmed: 2026-12-15
---

# Why

The worker skill lets a worker tick a moved DoD constant against its stated invariant only when the base moved it, citing the commits that moved it. A Files bullet or DoD whose path names a file the symbol never lived in produces the same symptom (the literal probe cannot reach its stated post-state) from a different cause: nothing moved, the author guessed the file. Reading it as drift sends the worker after commits that do not exist; reading it as a wrong premise stops a unit whose substance is sound. The pickaxe over both paths settles the cause in one command before any adjudication.

The plan skill's probe rule cannot catch this class at authoring time: it requires the pinned probe to print its stated baseline, and the baseline (`keyframes()`'s one `@throws`) reads correctly at the wrong path. Only the post-state is unreachable there.

# Evidence

2026-12-15, `@hellajs/css` on `v2` `20694478`. An approved css nit-sweep contract listed `packages/css/lib/keyframes.ts` with the delta "`removeKeyframes` `@throws`: `When obj is not a plain object.` -> the `keyframes()` wording", and the DoD `rg -c 'property value is a function' packages/css/lib/keyframes.ts` prints 2 (baseline 1: `keyframes()` only). Read against source: `rg -n 'export function removeKeyframes' packages/css/lib` printed only `packages/css/lib/removeKeyframes.ts`; `rg -c --include-zero 'property value is a function' packages/css/lib/keyframes.ts packages/css/lib/removeKeyframes.ts` printed `1` and `0`; the exact old text `@throws {Error} When obj is not a plain object.` existed only in `removeKeyframes.ts`. `git log --format='%h %ad %s' --date=short -S'export function removeKeyframes' -- packages/css/lib/keyframes.ts packages/css/lib/removeKeyframes.ts` printed one commit, `7836fcb2 2026-09-03 feat(css): complete API rebuild` (also the oldest entry of `git log --follow -- packages/css/lib/removeKeyframes.ts`), while the contract file's mtime was 2026-12-08: no commit ever removed the declaration from `keyframes.ts`, so the path was never true. A `css-best-practices` rule (`kf-canonical-removal`) cited `packages/css/lib/removeKeyframes.ts` for the same symbol.

The `@throws` text was applied at the symbol's real site (family total over both files 1 -> 2), the tick note stated the literal probe's real output (1 at the contract's path) and named the pickaxe evidence, and the path was routed to `plan` as a factual fix. Whether a worker may proceed on a contract-pointer defect that is not base drift is settled by no skill text: the worker skill's default for a wrong contract is return to `plan`, and this handling relied on an unattended run's instruction to resolve forks with the smallest safe option.
