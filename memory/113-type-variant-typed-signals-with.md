---
title: Type variant-typed signals with explicit generics for cva recipe props in skills fences
description: "`signal(\"sm\")` infers `Signal<string>`, so a Correct fence resolving a recipe with `button({ size: size() })` reds skills-check TS2322 - `CVAPropValue` demands `keyof VK & string`, fixed by declaring `signal<\"sm\" | \"lg\">(\"sm\")`."
tags: [css, cva, signal, skills-check, fences, best-practices-skills, generics]
confirmed: 2026-12-13
---

# Why

`vp run skills-check` (and `vp run doc-snippets` for package docs) typechecks executable fences against the real `@hellajs/css` and `@hellajs/core` source types. A recipe's prop type is `CVAPropValue<V[K], M>` — the scalar arm is `keyof VK & string`, the literal union of the variant's value names. A signal initialized from a plain string literal (`signal("sm")`) infers `Signal<string>` via `signal<T>(initialValue: T): Signal<T>` (literal widening), so `size()` returns `string` and `button({ size: size() })` fails with `TS2322: Type 'string' is not assignable to type 'CVAPropValue<...> | undefined'`. Declare the variant union explicitly (`signal<"sm" | "lg">("sm")`) so reactive recipe calls in `class={button({ size: size() })}` compile cleanly.

# Evidence

- Types read at `packages/css/lib/types.d.ts` (`CVAPropValue`, `CVAProps`), `packages/css/lib/cva.ts` (`cva` returns `(props?: CVAProps<V, M>) => string`), and `packages/core/lib/signal.ts` (`signal<T>(initialValue: T): Signal<T>`).
- Snippet typecheck pipeline: `scripts/skills-check.ts` and `scripts/snippets/tsc.ts` (`writeTsconfig` path-maps `@hellajs/*` to `packages/*/lib/index.ts`). Repro with `tsc` on `const size = signal("sm")` passed to `button({ size: size() })` fails with `TS2322: Type 'string' is not assignable to type 'CVAPropValue<{ sm: { padding: string; }; lg: { padding: string; }; }, CVAMedia> | undefined'`; declaring `signal<"sm" | "lg">("sm")` compiles clean.
- Verified examples & passing checks (2026-12-13): `.agents/skills/css-best-practices/rules/recipe-caller-reactivity.md`, `packages/css/docs/api/cva.mdx`, and `packages/css/docs/concepts/styling.mdx` all declare `signal<"sm" | "lg">(...)` / `signal<'sm' | 'lg'>(...)`; `node ./scripts/skills-check.ts` (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)`) and `node ./scripts/doc-snippets.ts` (`0 strict` findings) pass.
