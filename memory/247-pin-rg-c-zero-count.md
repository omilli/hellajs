---
title: Pin rg -c zero-count DoDs with --include-zero
description: "`rg -c` prints nothing and exits 1 on a file with zero matches, so a DoD that reads `rg -c <pattern> <file>` prints 0 never prints 0 by its literal command; add `--include-zero` (ripgrep 15.1.0) so the probe prints the literal 0, and when ticking an existing zero-count DoD cite the `--include-zero` run, or the empty output plus exit 1, as the zero"
tags: [rg, dod, probes, plans, worker, zero-count, include-zero]
confirmed: 2026-12-14
---

# Why

A removal DoD often states its post-state as a line count: `rg -c '<old string>' <file>` prints 0, baseline 1. rg's `--count` skips files with no matches, so the literal command prints an empty string where the DoD promises a `0`, and a worker who trusts the printed text has to adjudicate whether an empty output satisfies the item before ticking. `--include-zero` makes rg print the count for a zero-match file too, so the evidence matches the DoD text byte for byte. The exit status does not change: rg still exits 1 on zero matches, so a gate chained after the probe with `&&` stops there. Read the printed count as the DoD's result; the exit status alone cannot tell a zero from an error.

# Evidence

ripgrep 15.1.0, 2026-12-14. After removing a string from one file, `rg -c 'without cloning anything' packages/core/docs/concepts/reactivity.mdx` printed nothing and exited 1; `rg -c --include-zero 'without cloning anything' packages/core/docs/concepts/reactivity.mdx` printed `0`. The multi-pattern form behaved the same: `rg -c --include-zero -e '<pattern 1>' -e '<pattern 2>' <file>` printed `0` where the form without the flag printed nothing.
