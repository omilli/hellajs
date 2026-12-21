---
title: "Do not rely on alias narrowing for a mutable property path: copy the value to a const local or cast at the member access"
description: "Under TypeScript 7.0.2 a const alias of `typeof options.body === \"string\"` narrows later `options.body` reads only when the property is readonly; a mutable property on a parameter or const object stays the full union, so the plan-shaped reuse `if (isStringBody)` leaves `options.body.getReader()` a TS2339 until the value is copied to a const local or the member access is cast."
tags: [typescript, tsgo, narrowing, aliased-conditions, readonly, ts2339, ssr, doc]
confirmed: 2026-12-21
---

# Why

Aliased-condition narrowing (TS 4.4+) reaches a property path only when every link is immutable. A mutable property such as `DocOptions.body` (`packages/ssr/lib/types.d.ts`) read through a parameter or a `const` object does not narrow through `const isStringBody = typeof options.body === "string"`, even with no assignment to `options` anywhere in the function. The inline form `if (typeof options.body === "string") { return ... }` narrows the fall-through to `ReadableStream<string>`; replacing it with `if (isStringBody)` to reuse the alias silently drops that narrowing, and the next `options.body.getReader()` fails with TS2339 (`Property 'getReader' does not exist on type 'string | ReadableStream<string>'`). A contract that says "reuse the alias at the branch" reads as a pure refactor and is not: the type floor moves. Two shapes restore it without touching the branch: `const body = options.body` then alias and branch on `body` (the const local narrows), or cast at the one member access (`(options.body as ReadableStream<string>).getReader()`), the same cast the guard already needs for its own `.getReader` probe. A `readonly` property would narrow through the alias, but widening a public option interface to `readonly` for a checker convenience changes the exported type surface and is not worth it.

# Evidence

2026-12-21, `tsc --version` → `Version 7.0.2`, probes compiled with `tsc --ignoreConfig --noEmit --strict --target es2022 --lib es2022,dom <file>` (TS 7 refuses a file list beside a tsconfig without `--ignoreConfig`, error TS5112):

- parameter root, mutable `body`, `const isS = typeof options.body === "string"; if (isS) return options.body; return options.body.getReader()` → TS2339 at the `getReader` line.
- `const o: O = { body: "x" }` root, same shape → TS2339.
- `const body = options.body; const isS = typeof body === "string"; if (isS) return body; return body.getReader()` → compiles.
- `interface O { readonly body: string | ReadableStream<string> }` on the parameter root, same shape → compiles.

`packages/ssr/lib/doc.ts` `doc`: with the plan-shaped `if (isStringBody)` branch, `./node_modules/.bin/tsc -p packages/ssr/tsconfig.json --noEmit` exited 1 at `const reader = options.body.getReader()` (TS2339); after changing that one line to `(options.body as ReadableStream<string>).getReader()` it exited 0, and `vp run coverage ssr` + `vp run lint` exited 0 (the cast is erased in `dist/doc.js`).
