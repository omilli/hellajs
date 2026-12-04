---
title: Enumerate the scripts corpus with git ls-files, never shell globs
description: "Passing scripts/*/*.ts-style shell globs to rg/fd as explicit paths bypasses .gitignore and reaches an untracked scripts/node_modules/ (present on some machines, ~65 packages of stale .d.ts), polluting every import/dep/count probe with dozens of phantom files; build the file list with `git ls-files scripts/ utils/` (tracked = governed) and feed it via xargs."
tags: [scripts, audit, corpus, git-ls-files, globs, gitignore, node_modules, rg, fd, probe, false-positives]
confirmed: 2026-12-02
---
# Why

rg and fd honor `.gitignore` only for paths they discover themselves. A shell-expanded file list handed to them as explicit arguments (`rg pattern scripts/*.ts scripts/*/*.ts scripts/*/*/*.ts`) is taken verbatim: ignored trees match the glob, so the stray `scripts/node_modules/` some machines carry (a leftover `npm install` run with cwd `scripts/`, dated 2025, holding `ora`, `execa`, `fast-glob`, `yocto-*` and their `.d.ts` files) enters the probe. An external-import inventory over that corpus reported 47 specifiers with 37 "MISSING" from root `node_modules` and "UNDECLARED" in `package.json` — every one a type file from the stray dir — until the list was rebuilt from `git ls-files` (10 specifiers, all root-resolved and declared). The same pollution hits any count-based DoD over `scripts/` (JSDoc coverage, `existsSync` totals, line counts).

# Evidence

2026-12-02: `fd --full-path -q "scripts/node_modules$" .` exits 0 locally; `git ls-files scripts/node_modules | wc -l` = 0; `git check-ignore -v scripts/node_modules` → `.gitignore:2:node_modules`. `rg -o "from\s+[\"'][^\"']+[\"']" scripts/*.ts scripts/*/*.ts scripts/*/*/*.ts` listed `ora`, `execa`, `@fastify/busboy`, `stream/web`, … ; the same rg over `git ls-files scripts/ utils/ | rg '\.(ts|js)$'` (43 files) listed exactly `@babel/parser esbuild hellajs-compiler @hellajs/{css,dom,headless,resource,router} playwright`, all present under root `node_modules` and declared in root `package.json`.
