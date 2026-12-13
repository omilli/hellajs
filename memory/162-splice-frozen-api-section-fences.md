---
title: Splice frozen API-section fences from HEAD by script, never retype them
description: "When a docs sweep freezes every fence and table row under `## API` against HEAD, write the rewritten page with one placeholder line per frozen block, then splice the exact block text from `git show HEAD:<file>` by script; byte-identity holds on the first run, where retyping 100+ lines of signatures by hand risks typos and a diff/fix round-trip per miss."
tags: [docs, sweep, api-identity, probe, fences, HEAD, splice, verification]
confirmed: 2026-12-13
---

# Why

A prose-only docs sweep that freezes fenced blocks and table rows under `## API` against `HEAD` may edit the prose inside `## API` (bullets, method descriptions) but not one byte of its fences or table rows, and multi-method exports (`guides/docs.md` §Multi-Method Exports) place `###` method example fences inside that same `## API` slice too. Rewriting the page by hand means carrying every frozen block across verbatim: a 100+-line signature fence with ternary type mappings is one missed space from failing a byte-identity check after the whole page is written. Writing one placeholder line per frozen block and splicing the exact block text from `git show HEAD:<file>` by script removes the manual copy step so the frozen blocks stay byte-identical on the first pass (keep HEAD block order inside `## API` for any order-sensitive line comparison).

# Evidence

- `guides/docs.md` §Multi-Method Exports (`resource`, `resourceCache`, `store`) places `###` method sub-headings and their code examples under `## API`.
- `packages/store/docs/api/store.mdx` (`^## API\n` to `^## Key Concepts`) contains seven fenced blocks — a 128-line signature fence with ternary type mappings plus six method-example fences across `### $snapshot` (2), `### $update` (1), `### $cleanup` (1), and `### $subscribe` (2) — and eight `|` table rows (under `### $update`), within seven `.mdx` files under `packages/store/docs/` (`packages/resource/docs/api/resource.mdx` holds 16 fences and `packages/resource/docs/api/resourcecache.mdx` holds 18 fences under `## API`).
- Commit `3648bc65` (`git diff 3648bc65^..3648bc65 -- packages/store/docs/api/store.mdx`) confirms all seven fences (111-line signature fence at that revision, expanded to 128 lines in `7b5d4ec3`) and eight `|` table rows under `## API` stayed byte-identical across the 2026-11-27 prose rewrite. The sweep-local `node_modules/.cache/st-api-identity.py` probe used during that rewrite is absent on disk, and no API-identity probe is committed under `scripts/`.
- 2026-12-13 check against `HEAD`: a Python script reading `git show HEAD:packages/store/docs/api/store.mdx`, slicing `^## API\n` to `(?=^## |\Z)`, collecting the seven fences (toggling on triple-backtick fence lines, keeping delimiter lines) and eight `|` table rows, replacing each with a single `@@FROZEN_*@@` placeholder line, asserting count 1 per marker, splicing the extracted blocks back in HEAD order, and asserting no `@@FROZEN` remained round-tripped byte-identically (`spliced == api` → `True`).
