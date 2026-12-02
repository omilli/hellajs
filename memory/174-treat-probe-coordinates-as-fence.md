---
title: "Treat Probe A coordinates as fence lines: the first code line is one below"
description: "The code-example sweep's block inventory (blocks.mjs) prints `<file>:<line>` where `<line>` is the opening fence line itself (start = i + 1 for the fence's 0-based index i), so a driver that reads the block body must start at line + 1 and look for the fence marker at line - 1; treating the coordinate as the first code line throws 'no opening fence' on every block."
tags: [docs, sweep, probe-a, blocks-mjs, coordinates, fence-line, driver, off-by-one]
confirmed: 2026-12-02
---

# Why

A Probe D driver that reads a block out of its mdx at a Probe A coordinate has to know what the coordinate points at. The inventory script sets `start = i + 1` where `i` is the 0-based index of the line that starts with three backticks, so the printed coordinate is the 1-based line of the opening fence, and the first code line is one below. Two sweep units (core and resource, 2026-12) each lost a round-trip to a driver that treated the coordinate as the first code line and asserted the fence at `line - 1`. The same coordinate feeds the `--names` sweep, which prints `start + k` with `k = 0` for the first code line, so a hit on a block's first line is reported one line early.

# Evidence

`plans/code-examples/index.md` Probe A script: `if (!inFence) { inFence = true; start = i + 1; ... }` and `console.log(`${f}:${start}\t...`)` in `flush()`. 2026-12-02, resource docs sweep (worktree `../hellajs-wt/plans-code-examples`): a driver asserting `lines[line - 2].startsWith("```")` threw `no opening fence at packages/resource/docs/api/resource.mdx:8 (found: )` for the coordinate `:9`; changing the assertion to `lines[line - 1]` and the body start to `lines[line]` ran all 82 blocks.
