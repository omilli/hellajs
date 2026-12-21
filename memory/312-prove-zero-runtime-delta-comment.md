---
title: Prove zero runtime delta of a comment-only edit by byte-comparing dist/*.min.js across the rebuild
description: "For a comments/JSDoc-only source change, snapshot packages/<pkg>/dist after a build of the pre-edit source, let the coverage gate rebuild it, then cmp every *.min.js — byte-identical proves zero runtime delta mechanically, while the non-minified .js, .d.ts, sourcemaps, and sizes.json legitimately differ because they keep comments."
tags: [verification, dist, bundle, minify, comments, jsdoc, coverage, worker]
confirmed: 2026-12-21
---

# Why

A comment-only unit (JSDoc rewrites, stale citation fixes, a trailing-comment edit on a code line) must prove "zero runtime behavior change", and the usual proof is reading `git diff` — which is error-prone on lines that mix code with a trailing comment, and is a claim rather than a check. The build is asymmetric: the bundler strips comments from the minified artifacts but keeps them in the non-minified `dist/*.js`, the `.d.ts` JSDoc, the sourcemaps' `sourcesContent`, and the non-minified `bundleSize` entry in `sizes.json`. So after a comment-only edit, `diff -r` over `dist/` reports differences and can read as a regression; the artifact set that matters is the `.min.js` files. Conversely, a `.min.js` that differs after an allegedly comment-only edit exposes a real code delta hiding under a trailing-comment edit. Both outcomes are decided by one `cmp` loop instead of by diff-reading.

# Evidence

2026-12-21, `packages/ssr` after a comments/JSDoc-only edit to four `lib/` files (a split `@internal` JSDoc on `MARK_OPEN`/`MARK_CLOSE` in `lib/internal/walk.ts`, a trailing-comment symbol fix on the `case "lazy"` line of `lib/ssr.ts`, marker typos in the `HS_SWAP_SCRIPT` JSDoc of `lib/ssrStream.ts`, resolver citations in the `hoistHead`/`hoistHeadAsync` JSDoc of `lib/internal/head.ts`):

- `cp -r packages/ssr/dist .cache/dist-pre` (gitignored scratch) taken after the baseline `./node_modules/.bin/vp run coverage ssr` had built the pre-edit source.
- The gate `./node_modules/.bin/vp run coverage ssr` exited 0 with 9 files / 253 tests and 98.1 % stmts / 92.63 % branches / 100 % funcs / 100 % lines, identical to the pre-edit baseline.
- `diff -rq .cache/dist-pre packages/ssr/dist` listed `bundle.js`, `ssr.js`, `internal/head.d.ts`, `internal/walk.d.ts`, three `*.min.js.map`, and `sizes.json` (`ssr.regular.bundleSize` 4.32 → 4.33; `ssr.min.bundleSize` unchanged at 2.3). Filtering each text diff with `rg -v '^[+-]\s*(\*|//|/\*\*|\*/|$)'` left no line except the `lib/ssr.ts` code line whose trailing comment changed — its code portion byte-identical.
- `cmp -s` over `bundle.min.js`, `ssr.min.js`, `ssrStream.min.js`, `internal/head.min.js`, `internal/walk.min.js`: all five byte-identical.
- `./node_modules/.bin/vp run lint` exited 0 (0 errors; its 23 warnings pre-existing in `packages/ui/tests/components/menubar/`, none in `packages/ssr/`).
