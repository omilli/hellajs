---
title: Count a doc's last section without a trailing blank line; package mdx files end on a single newline
description: A line-count contract's per-section arithmetic (`46 lines -> 4 (heading, blank line, paragraph)`) counts the blank separator that ends every section but the file's last one; `packages/*/docs` mdx files end on a single newline (191 of 192), so the last section lands one line under the predicted total. Keep the single newline, never add a blank line to reach the number, and tick the DoD's threshold against the measured count.
tags: [worker, dod, line-count, mdx, eof, newline, docs]
confirmed: 2026-12-21
---
# Why

A docs-trim contract predicts the post-edit length section by section, and the habit that measures a section from its heading to the next heading carries the blank separator line in front of that next heading. The file's last section has no such line. Read literally, the predicted total is then one too high, and the cheapest way to hit the number is a blank line after the final paragraph, which contradicts the corpus convention and nothing ever removes (the formatter skips md and mdx). The count is evidence for a threshold (`wc -l` prints a number at or under a flag), so verify the threshold with the measured count, state the one-line difference on the tick, and route the constant back as a factual fix.

# Evidence

2026-12-21, `packages/router/docs/concepts/routing.mdx` after two of its sections were reduced to a summary plus a cross-reference: `wc -l` printed 755 against an authored 756, and `tail -c 2 <file> | xxd -p` printed `2e0a` (last prose character, then one newline). Census over `packages/*/docs/**/*.mdx` and `packages/*/docs/*.mdx` with the same command: 191 files end on one newline (`2e0a` 104, `600a` 70, `7c0a` 8, singletons 9) and 1 file ends on a blank line (`0a0a`). The section followed by another heading measured exactly its predicted six lines once the separator in front of that heading was counted; the last section measured three (heading, blank line, paragraph).
