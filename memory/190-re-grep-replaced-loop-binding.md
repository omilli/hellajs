---
title: "Re-grep a replaced loop binding across its whole function before verifying"
description: "Swapping a `readdirSync(dir, { withFileTypes: true })` loop for a names-only util call turns its `Dirent` binding into a plain string, and every other `entry.name` / `entry.isDirectory()` in that function is left dangling outside the edit's matched block; run `rg -n '\\b<binding>\\b' <file>` right after the edit, before any gate."
tags: [scripts, refactor, dirent, readdir, loop-binding, rg, edit, verify, guards]
confirmed: 2026-12-13
---

# Why

The guard scripts under `scripts/` walk directories with `for (const entry of fs.readdirSync(dir, { withFileTypes: true }))` and reference the `Dirent` more than once per loop body (`.name` in several pushes, `.isDirectory()` in the filter). Replacing such a loop with a names-only helper (`for (const pkg of getPackageDirectories())`) is done with a targeted edit whose `oldText` covers only the lines it names; a second `entry.name` a few lines away survives it. Nothing fails at edit time: the dangling identifier surfaces only at the gate, as `typescript(TS2304): Cannot find name 'entry'` under `vp run lint` and `ReferenceError: entry is not defined` when the guard runs under `vp run lint:guards`, costing a full lint + guards round and a debug cycle. One `rg` over the file immediately after the edit catches it for free.

# Evidence

2026-12-02, `scripts/type-visibility.ts` `findTypeFiles`: the loop head `const entries = fs.readdirSync(packagesDir, { withFileTypes: true }); for (const entry of entries) { if (!entry.isDirectory()) continue;` became `for (const pkg of getPackageDirectories()) {`, and the `types/${f}` push was rewritten to `pkg,`; the single-file push `results.push({ pkg: entry.name, relPath: "types.d.ts", fullPath: singleFile })` above it was missed. `./node_modules/.bin/vp run lint` exited 1 with `typescript(TS2304): Cannot find name 'entry'` at `scripts/type-visibility.ts:65:27`; `./node_modules/.bin/vp run lint:guards` exited 1 with `ReferenceError: entry is not defined` at the same line. `rg -n '\bentry\b' scripts/type-visibility.ts` printed exactly that one line; after changing it to `pkg,` both commands exited 0. The before/after is `git show 052bd8e7 -- scripts/type-visibility.ts` (the pre-fix push read `{ pkg: entry.name, relPath: "types.d.ts", ... }`); on the committed file the same `rg` probe matches only the JSDoc prose word `CLI entry` above `main` (no `entry` binding remains), and the push at `scripts/type-visibility.ts:65` reads `results.push({ pkg, relPath: "types.d.ts", fullPath: singleFile })`.
