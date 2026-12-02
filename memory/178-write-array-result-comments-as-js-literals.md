---
title: "Write array results in doc comments as JS literals, never Node's inspect spacing"
description: "console.log of an array prints Node's inspect form (`[ 1, 2 ]`, `[ 'a' ]`), but doc result comments across the swept packages use the JS-literal form (`// Logs: [1, 20]`, `// ['a']`); Probe D compares values and order, not Node's spacing, so a comment copied verbatim from a node run reads as a format drift and lands as a nit."
tags: [docs, comments, results, arrays, probe-d, node, console.log, convention, sweep]
confirmed: 2026-12-02
---

# Why

Probe D (executing a doc block under node and comparing stdout line by line to the comments) tempts an author to paste node's output verbatim. For arrays, `console.log('tags:', ['a'])` prints `tags: [ 'a' ]` and `console.log([1, 2])` prints `[ 1, 2 ]` (spaces inside the brackets, single-quoted strings). The swept corpus (core, resource, router docs after their code-example units) writes array results as JS literals in comments: `flush(); // Logs: [1, 20]`, `console.log(items()); // ['first', undefined, 'third']`. A comment in inspect spacing is the only visible difference between two blocks on the same page, and a reader comparing `// [ 'a' ]` with `// ['a']` cannot tell whether the spacing is meaningful. Compare values and order when probing; normalize spacing when writing.

# Evidence

`rg -n '// (Logs:? )?\[ '` over `packages/core/docs`, `packages/resource/docs`, `packages/router/docs`, `packages/dom/docs` after their sweep units: 0 hits; `rg -n '// (Logs:? )?\[[0-9a-z"\x27]'` over core, resource, router: `packages/core/docs/api/signalarray.mdx` `// Logs: [1, 20]`, `// [9, 20, 3]`, `// ['first', undefined, 'third']`, `packages/core/docs/concepts/reactivity.mdx` `// [0, 6]`, `packages/core/docs/api/flush.mdx` `// ["trigger is 0", "trigger is 1"]` (2026-12-02). Node v26 under `packages/store/dist`: `console.log('tags:', ['a'])` printed `tags: [ 'a' ]`; `console.log([1, 3], 'ada')` printed `[ 1, 3 ] ada`.
