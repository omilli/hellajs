---
title: "Detect TypeScript in a doc fence by TS-prefixed AST nodes, never by a jsx-only parse failure: Babel reads single-line object-shaped generics as comparisons"
description: "A fence-tag scanner that calls a block TypeScript because @babel/parser throws under jsx-only plugins misses signal<{ name: string } | null>(null): jsx-only Babel parses that as relational comparisons, so the block reads as plain JavaScript; decide TypeScript by parsing with [jsx, typescript] and walking for any node type starting with TS, and corroborate every jsx-only-failure zero with that walk."
tags: [docs, fences, babel, parser, jsx, typescript, language-tags, scanner, sweep, false-negatives]
confirmed: 2026-12-21
---
# Why

Two detectors look equivalent and are not. "Parses under jsx-only plugins" is not the complement of "contains TypeScript syntax". When a generic type argument is a single-line, object-literal-shaped type with no `?` or `;` members, the jsx-only grammar reads `<` and `>` as comparison operators and the type body as an object literal, so the fence parses clean. A sweep that enumerates mis-tagged `jsx` fences by jsx-only parse failure then undercounts silently: the scanner prints a plausible count, a token-regex cross-check misses the same block (a generic type argument is invisible to it), and the fence ships as `jsx` although it does not run as `.jsx`. Multi-line generics with `?:` or `;` members do throw under jsx-only, which makes the blind spot look closed.

# Evidence

2026-12-21, `@babel/parser` 7.29.9 on Node 26.5.0, direct probes.

- `parse("const user = signal<{ name: string } | null>(null);", { sourceType: "module", plugins: ["jsx"] })` returns an AST: a `BinaryExpression` (`<`) whose right operand is a `BinaryExpression` (`>`), that is `signal < { name: string } | null > (null)`. Appending `const view = signal(<div>Loading</div>);` does not change that.
- The same statement written multi-line with `isAdmin?: boolean;` throws under jsx-only (`Unexpected token, expected ","`) and parses under `["jsx", "typescript"]`.
- Exact oracle: parse with `plugins: ["jsx", "typescript"]`, walk the AST skipping `loc`, `start`, `end`, `extra`, and the `*Comments` keys, collect every `node.type` that starts with `TS`. The plain fence yields no TS nodes; the generic fence yields `TSTypeParameterInstantiation`, `TSUnionType`, `TSTypeLiteral`, `TSPropertySignature`, `TSStringKeyword`, `TSNullKeyword`.
- Run over `packages/router/docs/**/*.mdx` after a jsx-only-failure sweep had retagged every row it enumerated: the jsx-only-failure scanner printed `jsx-with-ts=0`, the TS-node walk printed one remaining `jsx` fence with TS nodes (`packages/router/docs/concepts/routing.mdx`, the Route Hooks login-redirect example opening `const user = signal<{ name: string } | null>(null);`). After retagging it both read zero and `rg -c '^\x60{3}tsx' packages/router/docs` rose from 29 to 30.
- Run over `packages/*/docs/**/*.mdx` the same day, the jsx-only-failure detector missed exactly one more such fence outside router: `packages/core/docs/api/untracked.mdx` (`TSTypeParameterInstantiation`, `TSNumberKeyword`).
- No guard sees the shape: `node ./scripts/doc-snippets.ts` printed `checked 140 docs, 891 blocks (0 strict, 108 tutorial findings)` before and after the retag (it groups `jsx` and `tsx` into one module family), and `node ./scripts/doc-structure.ts` stayed clean.
