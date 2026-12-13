---
title: Never leave a dynamic import() call alone on a line in doc code blocks
description: "scripts/snippets/emit.ts splitImports (shared by doc-snippets and skills-check) tears a line-initial dynamic import() and trailing block lines out as an import statement, mangling the enclosing declaration — keep import() inline in an expression or behind an await assignment."
tags: [doc-snippets, skills-check, docs, dynamic-import, code-blocks]
confirmed: 2026-12-12
---

# Why

`splitImports` in `scripts/snippets/emit.ts` (shared by `scripts/doc-snippets.ts` and `scripts/skills-check.ts`) tests `/^import\b/` against each trimmed line, classifying any line-initial dynamic `import(...)` as an import statement. Because a dynamic `import(...)` line ends in `)` or `.then(...)` rather than a trailing string specifier matching `/(?:from\s+)?["'][^"']+["']\s*;?\s*$/`, the multi-line continuation loop also swallows subsequent lines in the block until a line ends with a quoted string or the block ends. `emitModules` hoists that swallowed text to module top above `export async function __doc()` and joins remaining block bodies with `\n{\n`.

When the call is the body of an arrow (`const load = (): Promise<T> =>\n  import("./x").then(...)`), the declaration left inside `__doc()` loses its body: followed by another block, `\n{\n` turns the next block into the arrow's body (`TS2355` when that block returns nothing) while hoisted lines referencing block-scoped bindings fail with `TS2304`; as the final block, the dangling arrow fails parsing. A doc or skill rule file can fail `vp run doc-snippets` or `vp run skills-check` (gated in `vp run lint`) without any type-level error in the source snippet.

# Evidence

- `scripts/snippets/emit.ts` (`splitImports`, `emitModules`), imported by both `scripts/doc-snippets.ts` and `scripts/skills-check.ts`: `splitImports` checks `/^import\b/` on `lines[i].trim()` and loops while `!/(?:from\s+)?["'][^"']+["']\s*;?\s*$/`.
- Running `splitImports` directly on a block with `const loadProfile = (): Promise<ComponentFn> =>\n  import("./UserProfile").then((mod) => mod.default);` followed by `<Lazy loader={loadProfile} loading={<div>Loading...</div>} />` left only `const loadProfile = (): Promise<ComponentFn> =>` in `body` and hoisted `"import(\"./UserProfile\").then((mod) => mod.default); <Lazy loader={loadProfile} loading={<div>Loading...</div>} />"` into `imports`. Restructuring to `const mod = await import("./UserProfile");` (line starts with `const`) produced `imports: []` with the full function intact in `body`.
- `packages/dom/docs/api/lazy.mdx` keeps `import()` behind `const mod = await import("./UserProfile");` in `loadProfile` and inline in arrow attributes/properties (`loader={() => import("./HeavyComponent").then((mod) => mod.default)}`, `loader={() => import("./HeavyChart").then((m) => m.default)}`, `loader: () => import("./Component1").then((mod) => mod.default)`).
- Passing checks: `node ./scripts/doc-snippets.ts` (140 docs, 888 blocks, 0 strict findings) and `node ./scripts/skills-check.ts` (13 skills, 209 rule files, 209 blocks, 0 findings).
