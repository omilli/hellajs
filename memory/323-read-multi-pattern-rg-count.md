---
title: Read a multi-pattern rg count probe as one alternation total per file, never one count per -e
description: "`rg -U --count-matches -e P1 -e P2 <file>` ORs its `-e` patterns into one regex and prints ONE number per file, the total matches across every pattern, and prints nothing at zero. A multi-site DoD glossed "each `rg` prints `1`" is unsatisfiable by its own command once a probe carries two or more `-e` patterns; the operative expectation is the per-command total (`# N`), so tick against the total, cite the gloss mismatch, and route the gloss to `plan` as a factual fix. Take the paired pre-fix reading after the fix has landed without stashing: `git show HEAD:<file> | rg -U --count-matches <patterns> -` reads the HEAD blob over stdin."
tags: [rg, count-matches, multi-pattern, alternation, dod, probes, worker, plan, git-show, stdin, zero-count]
confirmed: 2026-12-21
---

# Why

`rg --count-matches` (like `-c`) reports per-file counts. With several `-e` flags the patterns are alternated into a single regex, so a file matching each pattern exactly once prints one number, the sum, not one line per pattern. A DoD author who verifies each site on its own and then glosses the probe "each `rg` prints `1`" has written an item whose literal command cannot print `1` for any multi-pattern probe. A worker who trusts the gloss over the command must either stall on a mismatch or mis-tick. The inline per-command expectation (`# 5`) is the measured value and the only one the command can produce. The zero case compounds it: at zero matches rg prints nothing and exits 1, so the pre-fix half of the probe needs an explicit `(no match)` fallback (`|| echo "(no match)"`) to read as a deliberate zero rather than a broken probe.

# Evidence

ripgrep 15.1.0, 2026-12-21, verifying a fifteen-site one-line insertion across five test files with six text probes. The three single-pattern probes (`rg -U --count-matches -e '<one pattern>' <file>`) printed `1`, `1`, `1`. The three multi-pattern probes (`-e` × 5, × 2, × 3, each `-e` matching a distinct site once) printed `5`, `2`, `3`: one number per file, the sum over the alternation. The same six patterns over the pre-fix blobs, `git show HEAD:<file> | rg -U --count-matches <patterns> -`, printed nothing for all six. The contract's gloss ("each `rg` prints `1`") contradicted its own inline `# 5`, `# 2`, `# 3` expectations; the totals summed to the fifteen contracted sites, so the unit was ticked against the totals with the gloss mismatch disclosed and routed to `plan`.
