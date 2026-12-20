---
title: Read rg -L as --follow, never as files-without-match
description: 'In ripgrep `-L` is `--follow` (follow symlinks), not grep''s files-without-match: `rg -L "<pattern>" <dir>` exits 0 and prints every matching line, so a probe meant to list the files lacking a token (piped to `wc -l`, or read as a file list) reports the opposite set with no error; the file-list flags are `-l` (`--files-with-matches`) and `--files-without-match`, and both print nothing on an empty result, so judge emptiness by exit status.'
tags: [rg, grep-habits, files-without-match, follow, probes, sweep, baseline]
confirmed: 2026-12-20
---

# Why

"Which files lack X" is a standard audit and DoD probe (files missing a shared helper, a guard,
an import). The grep habit `-L` reaches ripgrep as `--follow`: the command succeeds, prints the
matching lines instead of the non-matching files, and nothing signals the swap. A count taken over
that output is the count of matching lines; a list read from it is the set of files that DO carry
the token — a wrong premise or a wrong baseline that reads as clean. Lowercase `-l`
(`--files-with-matches`) and `--files-without-match` are the two file-list flags; both print
nothing on an empty result, so judge emptiness by the exit status (1 = no match), never by empty
stdout.

# Evidence

2026-12-20, ripgrep 15.1.0. `rg --help` lists `-L, --follow` and `--files-without-match`, and
documents no negation for `-L`. A probe `rg -L -F 'resetTestState' -g '*.test.ts'
packages/resource/tests`, meant to list the test files lacking the helper, printed every matching
line of the 35 files that carry it (exit 0); the correct list came from
`rg --files-without-match -F 'resetTestState' -g '*.test.ts' packages/resource/tests` (exit 0, one
path: `packages/resource/tests/bundle.test.ts`).
