---
title: "Write array results in doc comments as JS literals, never Node's inspect spacing"
description: "console.log of an array prints Node's inspect form (`[ 1, 2 ]`, `[ 'a' ]`), but doc result comments across the package docs use the JS-literal form (`// Logs: [1, 20]`, `// ['a']`); when confirming a block by running it under node, compare values and order, not Node's spacing, so a comment copied verbatim from a node run reads as a format drift and lands as a nit."
tags: [docs, comments, results, arrays, console-output, node, console.log, convention, spacing]
confirmed: 2026-12-13
---

# Why

Confirming a doc block by running it under node and comparing stdout line by line to the comments tempts an author to paste node's output verbatim. For arrays, `console.log('tags:', ['a'])` prints `tags: [ 'a' ]` and `console.log([1, 2])` prints `[ 1, 2 ]` (spaces inside the brackets, single-quoted strings). The package docs corpus (core, resource, router, dom) writes array results as JS literals in comments: `flush(); // Logs: [1, 20]`, `console.log(items()); // ['first', undefined, 'third']`. A reader comparing `// [ 'a' ]` with `// ['a']` cannot tell whether the spacing is meaningful. Compare values and order when probing; normalize spacing when writing.

# Evidence

`rg -n '// (Logs:? )?\[ '` over `packages/core/docs`, `packages/resource/docs`, `packages/router/docs`, `packages/dom/docs`: 0 hits (also 0 over every `*.md`/`*.mdx` under `packages/`, `docs/src`, `examples/`, and `README.md`); `rg -n '// (Logs:? )?\[[0-9a-z"\x27]'` over core, resource, router: 10 hits, all in `packages/core/docs`: `api/signalarray.mdx` `// [9, 20, 3]`, `// Logs: [1, 20]`, `// Logs: [1, 20, 3]`, `// ['first', undefined, 'third']`; `api/signalmap.mdx` `// ['bob', 'alice']`; `api/flush.mdx` `// ["trigger is 0", "trigger is 1"]`; `concepts/reactivity.mdx` `// [0, 6]`; `patterns/reactivity.mdx` `// [0, 2]` (2026-12-13). No rule in `guides/docs.md` or `.agents/skills/docs-writer/rules/` codifies the array spacing; the convention lives only in the corpus. Node v26.5.0 (`.node-version` pin): `console.log('tags:', ['a'])` prints `tags: [ 'a' ]`; `console.log([1, 2])` prints `[ 1, 2 ]`; `console.log([1, 3], 'ada')` prints `[ 1, 3 ] ada`.
