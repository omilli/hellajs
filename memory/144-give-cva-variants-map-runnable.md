---
title: Give cva() a variants map in runnable examples; CVAConfig.variants is required
description: "cva({ base: style([defaults, overrides]) }) is not a complete call; CVAConfig.variants is required (and enforced at runtime), so a runnable doc or skill block written that way fails typechecking with TS2741."
tags: [css, cva, docs, doc-snippets, skills-check, types, examples]
confirmed: 2026-12-13
---
# Why

`cva({ base: style([defaults, overrides]) })` reads as the complete recipe-override bridge, but it is not a valid call: `CVAConfig.variants` is a required property in the type contract and `cva()` also throws at runtime when `variants` is not a plain object. A runnable doc or skill-rule block authored that shorthand way fails typechecking with TS2741 under `vp run doc-snippets` (strict tier) and `vp run skills-check` (part of `vp run lint` / `lint:guards`), since both share `scripts/snippets/tsc.ts`. The shorthand is fine in prose naming the `base:` slot (as in `packages/css/docs/concepts/styling.mdx`); any runnable block needs a minimal `variants` map beside `base`.

# Evidence

- `packages/css/lib/types.d.ts` `CVAConfig`: `variants: V;` carries no `?`, while `base?: StyleObject | string;` is optional (verified 2026-12-13).
- `packages/css/lib/cva.ts` `cva`: throws `[css] cva: expected a variants object, received …` when `!isPlainObject(variants)`; pinned in `packages/css/tests/cva.test.ts` (`{ variants: null }`).
- `packages/css/docs/api/cva.mdx` API signature mirrors `variants: V;` required and `base?: StyleObject | string;` optional; `packages/css/docs/concepts/styling.mdx` uses `base: style([defaults, overrides])` only in prose while every runnable `cva()` block in `packages/css/docs/` and `.agents/skills/css-best-practices/` passes a `variants` map.
- `./node_modules/.bin/tsc` (TS 7.0.2, same `tsconfig.base.json` + `@hellajs/css` path mapping used by `scripts/snippets/tsc.ts`) on `cva({ base: style([fieldBase, overrides]) })` (2026-12-13):

    TS2741: Property 'variants' is missing in type '{ base: string; }' but required in type 'CVAConfig<CVAVariants, CVAMedia>'.

- `vp run doc-snippets` (checked 140 docs, 888 blocks, 0 strict findings) and `vp run skills-check` (checked 13 skills, 209 rule files, 209 blocks, 0 findings) both exit 0 (2026-12-13). A probe that exercises only `style()` overload resolution cannot reveal this: the error needs a `cva()` call to appear.
