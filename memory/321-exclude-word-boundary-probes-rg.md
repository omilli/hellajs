---
title: "Exclude $ from word-boundary probes: rg -w update matches $update because $ is a non-word char; use a PCRE2 lookaround"
description: "rg -w treats $ as a non-word char, so -w update reports a match on a file that holds only $update; probe bare identifiers beside $-prefixed members with rg -P '(?<![\\w$])name(?![\\w$])' instead"
tags: [rg, word-boundary, probe, anchor, $update, store, audit-docs, drift, false-positive]
confirmed: 2026-12-21
---

# Why

rg's `\w` is `[0-9A-Za-z_]`. `$` is not a word char, so a word boundary sits between `$` and the letter after it, and `-w update` matches `$update`. Every store member is `$`-prefixed (`$snapshot`, `$update`, `$cleanup`, `$subscribe`), so an anchor probe of the form `rg -w -q "<symbol>" <file>` exits 0 for a bare `update` or `snapshot` on a file that carries only the `$`-form. That false positive hides exactly the drift class "prose names `update` where the member is `$update`": the probe says the bare identifier exists, so the slipped name reads as a valid anchor. A quoted message literal drifts the same way (`[store] update:` for `[store] $update:`), and `-F` on the bracketed prefix is the probe that catches it.

# Evidence

2026-12-21, repo root, `packages/store/lib/types.d.ts` holds the member as `$update` and no bare `update` identifier:

    rg -n -w update packages/store/lib/types.d.ts
    108: * partial patches (a write over an element store routes through `$update`
    160: * - $update(partial): Deep merge partial updates into store; ...
    238: /** Parses stored raw into an $update()-shaped partial; ... */
    (exit 0: every hit is `$update`)

    rg -n -P '(?<![\w$])update(?![\w$])' packages/store/lib/types.d.ts
    (no output, exit 1: the true reading)

The row check over a `| \`lib/x.ts\` | symbols |` file-map table (first bare backticked identifier of each cell, matched with `(?<![\w$])name(?![\w$])`) surfaced the same slip as its one broken row (`lib/types.d.ts`) where `rg -w` had read it as present.
