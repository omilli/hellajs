---
title: Reach the ssr ForEach nullish-each arm with a render-time nullish getter, never an each={null} literal
description: "dom's `ForEach` throws `[dom] ForEach: each is required` at construction on a nullish `each`, so a parity-table row `each={null as unknown as number[]}` compiles (the cast satisfies `tsc`) yet throws while the table module loads, failing every suite that imports the helper before any walker runs. The `each ?? []` arms in ssr's `renderDynamic` and `renderDynamicGen` are reachable only through a callable `each` that resolves nullish at render time: `each={() => null as unknown as number[]}`."
tags: [ssr, tests, foreach, parity, each, constructor-validation, cast, plan, worker]
confirmed: 2026-12-21
---

# Why

A parity row is evaluated eagerly when `tests/helpers.tsx` builds `parityCases`, so a row
whose node cannot be constructed does not fail one test — it throws during the module load
of every test file importing the helper, and the gate reports 7 of 9 suites failed with a
stack that points at the helper, not at the row. The type probe a contract runs (`as unknown
as number[]`) cannot catch this: the cast compiles, the factory still throws. Public
component factories validate required props at construction (`ForEach` checks `each` and
`use` before returning its render fn), so a literal that the factory rejects is an
unrealizable input no matter how it is cast; the arm the row targets (`resolveValue(each) ?? []`
/ `(await resolveAsync(each)) ?? []`) is a render-time defensive arm, reached only when a
truthy-at-construction callable resolves to `null`/`undefined` when the walker calls it.

# Evidence

- `packages/dom/lib/ForEach.ts` `ForEach`: `if (!props.each) throw new Error("[dom] ForEach: each is required");`
  runs before the render fn is returned, so `<ForEach each={null} …>`, `ForEach({ each: null })`
  and `component(ForEach, { each: null })` all throw; a function `each` is truthy and passes.
- `packages/ssr/lib/ssr.ts` `renderDynamic` `case "forEach"`: `const each = resolveValue(props.each); … const arr = each ?? [];`
  and `packages/ssr/lib/internal/walk.ts` `renderDynamicGen` `case "forEach"`:
  `const arr = ((await resolveAsync(props.each)) as unknown[]) ?? [];` — the arms the row covers.
- 2026-12-21, a fresh component worktree: the contract's row `<ForEach each={null as unknown as number[]} use={(n: number) => <li>{n}</li>}></ForEach>`
  in `parityCases` made `vp run coverage ssr` exit 1 with `Error: [dom] ForEach: each is required`
  at `packages/ssr/tests/helpers.tsx` for 7 of 9 files (6 tests ran). Replacing the literal with
  `each={() => null as unknown as number[]}` (the suite's Promise-getter cast idiom in
  `ssr-async.test.tsx`) passed the same gate: 9/9 files, 250 tests, and the istanbul JSON read
  `dist/ssr.js` L15 `binary-expr [10,2]` and `dist/internal/walk.js` L11 `binary-expr [10,2]`
  (both arms off zero under `ssr`, `ssr.async`, and `ssr.stream`, parity `toBe` green).
