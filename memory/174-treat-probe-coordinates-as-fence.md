---
title: "Treat Probe A coordinates as fence lines: the first code line is one below"
description: "The block-inventory probe (.cache/blocks.mjs) prints `<file>:<line>` where `<line>` is the 1-based line number of the opening fence itself (start = i + 1 for the fence's 0-based index i), so a driver indexing 0-based lines must check the fence marker at lines[line - 1] and start the block body at lines[line] (1-based line + 1); treating the coordinate as the first code line (fence at lines[line - 2]) throws 'no opening fence' on every block."
tags: [docs, sweep, probe-a, blocks-mjs, coordinates, fence-line, driver, off-by-one]
confirmed: 2026-12-13
---

# Why

A Probe D driver that reads a block out of its mdx at a Probe A coordinate has to know what the coordinate points at. The inventory script sets `start = i + 1` where `i` is the 0-based index of the line that starts with three backticks, so the printed coordinate is the 1-based line of the opening fence (`lines[line - 1]`), and the first code line is one below (`lines[line]`, 1-based `line + 1`). Two docs sweeps (core and resource, 2026-12) each lost a round-trip to a driver that treated the coordinate as the first code line and asserted the fence at 1-based `line - 1` (`lines[line - 2]`). The same coordinate feeds the `--names` sweep, which prints `start + k` over `body.forEach((l, k) => ...)` where `body[k]` sits at 1-based line `start + 1 + k`, so every `--names` hit (starting at `k = 0` for the first code line) is reported one line early.

# Evidence

`.cache/blocks.mjs`: `if (!inFence) { inFence = true; start = i + 1; lang = l.slice(3).trim(); body = []; }` and ``console.log(`${f}:${start}\t...`)`` in `flush()`, plus ``body.forEach((l, k) => { ... console.log(`${f}:${start + k}\t${m[1]}\t${l.trim()}`); })`` in `namesMode`. 2026-12-02, resource docs sweep: a driver asserting ````lines[line - 2].startsWith("```")```` threw `no opening fence at packages/resource/docs/api/resource.mdx:8 (found: )` for the coordinate `:9`; changing the assertion to `lines[line - 1]` and the body start to `lines[line]` resolved the failure.

Re-verified 2026-12-13 against `.cache/blocks.mjs` and `packages/resource/docs/api/resource.mdx`: `node .cache/blocks.mjs packages/resource/docs` prints `packages/resource/docs/api/resource.mdx:9` (`# 6 docs, 86 blocks, 0 export-bearing`), where 1-based line 8 (`lines[7]`) is blank, line 9 (`lines[8]`) is the opening ```` ```typescript ```` fence, and line 10 (`lines[9]`) is `import { effect } from '@hellajs/core';`.
