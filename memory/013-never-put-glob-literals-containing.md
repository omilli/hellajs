---
title: Never put glob literals containing star-slash in block comments
description: A glob like packages/*/dist or src/**/*.mjs written inside a /* */ or /** */ comment terminates the comment at the star-slash sequence and the formatter/parser dies with a confusing "Unexpected token" — spell globs out in prose in comments; globs belong in string literals.
tags: [lint, oxfmt, comments, jsdoc, globs, coverage]
confirmed: 2026-12-12
---
# Why

Any `*/` sequence closes a block comment, so glob literals (`packages/*/dist/*.js`, `plugins/**/*.mjs`, `**/*.{js,mjs}`) cannot appear in `/* */` or `/** */` text — the comment silently ends mid-glob and the remainder parses as code. The failure is doubly confusing because the reported error position lands lines after the real cause. Line comments (`//`) are unaffected. This bites constantly in this repo: scripts and configs are full of glob literals, and JSDoc prose naturally wants to quote them.

# Evidence

- `scripts/coverage.ts` documents its measurement targets in prose inside the `vpBin` `/** */` block ("top-level `dist` .js files plus `dist/internal`", "every plugin .mjs source") while keeping the glob string literals (`packages/*/dist/*.js`, `plugins/**/*.mjs`, etc.) inside `repoFlags()` and `scopeFlags()`. `./node_modules/.bin/vp check scripts/coverage.ts` exits 0.
- Verified with `./node_modules/.bin/vp fmt --stdin-filepath scripts/coverage.ts`: putting `packages/*/dist/*.js` and `plugins/**/*.mjs` into that `/** */` block fails with `x Unexpected token` (exit 2); `packages/*/dist/*.js` alone closes the comment at `*/`, parses `dist` as an expression statement (`dist;`), and reopens a block comment at `/*.js`. The same globs in a `//` line comment exit 0.
- Verified with `node --input-type=module-typescript`: the same `/** */` block fails at parse time with `SyntaxError [ERR_INVALID_TYPESCRIPT_SYNTAX]: Expression expected` (exit 1).
- `guides/scripts.md` (§Verification Checklist → Toolchain) also forbids `*/` sequences inside block comments for scripts.
