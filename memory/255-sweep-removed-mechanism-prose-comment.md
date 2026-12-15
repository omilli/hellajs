---
title: Sweep removed-mechanism prose with a comment-prefix-tolerant multiline pattern
description: "A single-line `rg 'build frame'` misses a phrase wrapped inside a comment — the wrap puts `// ` or ` * ` between the words — so a blast-radius sweep for a deleted mechanism's name also runs `rg -n -U 'build\\n\\s*(//|\\*)?\\s*frame'` over the source before the sweep is called clean."
tags: [rg, sweep, blast-radius, comments, multiline, stale-prose, verification]
confirmed: 2026-12-15
---
# Why

Deleting a mechanism (a build-frame stack, a cleanup overlay) leaves comments that describe it. A stale comment is drift inside the change's blast radius, and the single-line grep that "found them all" reports clean while one survivor sits across a line break.

# Evidence

2026-12-15, `packages/dom/lib` after deleting the build-frame stack. `rg -n -i 'overlay|build frame|build-frame|build parent|creation-time' packages/dom/lib -g '*.ts'` printed seven sites, all fixed; a later read of `internal/utils.ts` → `resolveDeep` showed "…construct outside the consumer's build" / "// frame and reduce the root to a text-coercion." still there. `rg -n -U -i 'build\n\s*(//|\*)?\s*frame' packages/dom/lib -g '*.ts'` printed exactly that site; the same pattern without the `(//|\*)?` allowance matched nothing. `rg` exits 1 on no match and prints nothing with `-c` (never "0") — guard scripts use `! rg -q`, and a `rg` whose output is piped is checked through `${PIPESTATUS[0]}`.

# Ritual

After a removal sweep, re-grep the phrase with the comment-tolerant multiline pattern. Key guard scripts on `rg -q`, never on `rg -c` output.
