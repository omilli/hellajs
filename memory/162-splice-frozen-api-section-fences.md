---
title: Splice frozen API-section fences from HEAD by script, never retype them
description: "When a docs sweep freezes every fence and table row under `## API` (the API identity probe byte-compares them against HEAD), write the rewritten page with one placeholder line per frozen block, then splice the exact block text from `git show HEAD:<file>` by script; the probe reads changed=0 on the first run, where retyping 150 lines of signatures costs a probe failure, a diff, and a fix round-trip per typo."
tags: [docs, sweep, api-identity, probe, fences, HEAD, splice, verification]
confirmed: 2026-11-27
---

# Why

A sweep unit that gates on `python3 <api-identity probe> <pkg>` printing `changed=0` may edit the prose under `## API` (bullets, method descriptions) but not one byte of its fenced blocks or table rows, and a multi-method export's `###` example fences sit inside that slice too. Rewriting the page by hand means carrying those blocks across verbatim. A 150-line signature fence with ternary type mappings is one missed space from `API-BLOCKS-CHANGED <file>`, and the failure surfaces only after the whole page is written. A placeholder-and-splice approach removes the human copy step: the frozen text never passes through the author's hands, and the probe becomes a one-time confirmation instead of a debugging loop.

# Evidence

2026-11-27, `packages/store/docs/api/store.mdx`: the rewritten file was written with eight markers (`@@FROZEN_SIGNATURE@@`, `@@FROZEN_SNAPSHOT_A@@`, `@@FROZEN_SNAPSHOT_B@@`, `@@FROZEN_UPDATE@@`, `@@FROZEN_CLEANUP@@`, `@@FROZEN_SUBSCRIBE_A@@`, `@@FROZEN_SUBSCRIBE_B@@`, `@@FROZEN_TABLE@@`). A python heredoc read `git show HEAD:packages/store/docs/api/store.mdx`, sliced `^## API\n` to the next `^## ` with the probe's own regex, collected the seven fences (toggle on ``` lines, keep the delimiter lines) and the eight `|` table rows, asserted each marker count was exactly 1, replaced them, and asserted no `@@FROZEN` remained. `python3 node_modules/.cache/st-api-identity.py store` printed `API identity files=7 changed=0` on the first run after the splice and stayed there through every later prose edit. The frozen-block order inside `## API` must stay the HEAD order, because the probe compares the kept lines as one string.
