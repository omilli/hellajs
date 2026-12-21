---
title: Index istanbul coverage-final.json by absolute path or suffix match, never a repo-relative path
description: "`vp test --coverage --coverage.reporter=json` writes coverage-final.json whose top-level keys are ABSOLUTE filesystem paths of the instrumented files (for example /abs/repo/packages/x/dist/y.js), not repo-relative ones; a jq lookup such as .["packages/x/dist/y.js"] yields null and exits 5 (null has no keys). Select the entry by suffix (endswith) or build the key from the absolute path, then read per-line statement counts from statementMap/s and per-arm branch counts from branchMap/b."
tags: [coverage, istanbul, jq, vp, verification, dist, per-line, worktree]
confirmed: 2026-12-21
---
# Why

A DoD that names a dist line ("`dist/ssr.js` line 37 is covered") needs per-line statement and branch counts, and the v8 text table cannot supply them: it omits fully covered files entirely and its `Uncovered Line #s` column lists branch-gap lines, not zero-statement lines. The machine-readable report is `coverage-final.json`, but its top-level object is keyed by the absolute path of each instrumented file as vitest resolved it on disk. A repo-relative key misses with `jq: error … null (null) has no keys` and exit 5, which reads like a broken report rather than a wrong key. Under a component worktree the absolute prefix is the worktree root (`/…/hellajs-wt/<slug>/…`), never the main tree's, so a key copied from a main-tree run misses too.

# Evidence

Verified 2026-12-21 from a component worktree root. Command (include globs single-quoted, or the shell expands them to file names):

    NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/ssr/tests --coverage \
      '--coverage.include=packages/ssr/dist/*.js' \
      '--coverage.include=packages/ssr/dist/internal/*.js' \
      '--coverage.exclude=packages/ssr/dist/bundle.js' \
      '--coverage.exclude=packages/ssr/dist/**/*.min.js' \
      --coverage.reporter=json --coverage.reportsDirectory=.cache/<probe> --coverage.reportOnFailure

`jq -r 'keys[]' .cache/<probe>/coverage-final.json` printed 11 keys, every one absolute (`/home/milli/dev/hellajs-wt/<slug>/packages/ssr/dist/ssr.js`, `…/dist/internal/walk.js`, …). `jq '."packages/ssr/dist/ssr.js" | …'` printed `jq: error …: null (null) has no keys` and exited 5; the same query keyed by the absolute path returned the per-line data (`dist/ssr.js` line 37: statement count 3, `cond-expr` branch counts `[2, 1]`).

Suffix-selected lookup that works from any root:

    jq -r --arg suffix "/packages/ssr/dist/ssr.js" '
      to_entries[] | select(.key | endswith($suffix)) | .value as $m
      | ([$m.statementMap | to_entries[] | select(.value.start.line == 37) | "stmt idx=\(.key) count=\($m.s[.key])"]),
        ([$m.branchMap | to_entries[] | select(.value.line == 37) | "branch idx=\(.key) type=\(.value.type) counts=\($m.b[.key])"])
    ' .cache/<probe>/coverage-final.json

`statementMap` entries are keyed by statement index (not line) with 1-based `start.line`; `s[idx]` is the hit count. `branchMap` entries carry a 1-based `line` and `type`; `b[idx]` is one hit count per arm. File totals: `[$m.s[]] | map(select(. > 0)) | length` over `[$m.s[]] | length` (same shape for `b` and `f`).
