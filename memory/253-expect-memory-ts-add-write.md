---
title: Expect memory.ts add to write into the worktree's carried memory, never re-home it
description: "`node .agents/skills/memory/memory.ts add` resolves the KB by walking up from cwd to the nearest `.git`; a linked worktree root holds a `.git` file, so the entry lands in the worktree's carried `memory/` at that set's next ID — do not re-home it to or from the main tree."
tags: [memory, worktree, memory.ts, kb, merge, skill-drift]
confirmed: 2026-12-15
---
# Why

The memory skill's Step 3 says the auto-resolver "still targets the main repo's KB" and prescribes re-homing the written file into the worktree and deleting the main-tree write. Acting on that sends a `mv` after a file that was never in the main tree: two guard scripts refused in a row, and an `ls -t | head -1` fallback picked an unrelated older entry (newest by mtime, not by ID) instead of the new file.

# Evidence

2026-12-15, component worktree under `../hellajs-wt/`. `.agents/skills/memory/memory.ts` → `defaultRoot()`: `let cur = process.cwd(); for (;;) { if (existsSync(join(cur, ".git"))) return join(cur, "memory"); ... }` — a linked worktree root carries a `.git` file (the gitdir pointer), so `ROOT` resolves to `<worktree>/memory`. `memory.ts add "<title>"` run from the worktree printed `252-interleave-b-inert-bytes-control.md`; `ls memory/252-*` resolved in the worktree (210 entries) while the main tree stayed at 209 entries with `git status` listing only its pre-existing modifications. `ls -t memory/*.md | head -1` in the main tree returned `251-never-hand-edit-dist-counterfactual.md`.

# Ritual

Run the allocator from inside the worktree and verify with `ls memory/<id>-*` there. Hand-written entries take the carried set's next free ID. The memory skill's Step 3 carried the stale resolver clause until its 2026-12-15 correction.
