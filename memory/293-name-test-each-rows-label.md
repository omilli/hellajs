---
title: Name test.each rows with a label column, since Vitest spreads an array row across title placeholders
description: "Vitest 5.0.4 feeds one array-row element to each `%[sdjifoOc]` placeholder in a test.each title while a mixed table still hands the whole row to the callback, so `%j`, `%o` or `%s` over a table holding an array row names the first element (`1` for `[1, 2]`); `%j` prints `NaN` as `null` and `%p` is no placeholder. A title that must name the row's value takes tuple rows with a leading string label and `%s` (callback `(_, ...row)`)."
tags: [vitest, test-each, format-title, placeholders, test-names, naming, worker, plan]
confirmed: 2026-12-20
---

# Why

A `test.each` title template is the only name its generated tests get, and it is a claim about
the runner's formatting, not about the test. Swapping an index suffix (`%#`) for a value
placeholder to satisfy "name reflects what is asserted" reads as a one-line change, but Vitest
treats an array row as a spread: `formatTitle` receives the row's elements as `items` and hands
`items[i++]` to each placeholder, so a single placeholder names element 0. The callback still
receives the whole row whenever the table is mixed (not every row is an array), so the test
passes while its title names an input no row holds, and a failing run points at the wrong row.
`%j` is `JSON.stringify`, so `NaN` and `undefined` inside an object row collapse to `null`.
No template-only edit fixes an array row; the rows have to carry the name.

# Evidence

2026-12-20, vitest 5.0.4 (`node_modules/vitest/package.json`).
`node_modules/vitest/dist/chunks/run.Cm2sd7-x.js`: `arrayOnlyCases = cases.every(Array.isArray)`;
per row `items = Array.isArray(i) ? i : [i]`; a mixed table calls `handler(i)`, an all-array
table `handler(...items)`; `formatTitle` computes `count` as the number of `%` characters in the
template and calls `format([match, items[i++]])` while `i < count`.
`node_modules/vitest/dist/chunks/display.BlTmubjj.js`: `formatRegExp = /%[sdjifoOc%]/g`; `%j`
returns `JSON.stringify(args[i++])`; `%o`/`%O` return `inspect`.

Scratch test under `packages/resource/tests/` (deleted afterwards), run with
`NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test <file> --reporter=verbose`, rows
`"config"`, `null`, `[1, 2]`, `{ maxSize: -1 }`, `{ maxSize: Number.NaN }`,
`{ enableLRU: "yes" }`:

- `"setConfig rejects %j"` rendered `"config"`, `null`, `1`, `{"maxSize":-1}`, `{"maxSize":null}`,
  `{"enableLRU":"yes"}`; the callback logged `array [1,2]` for the `1` row.
- `"setConfig rejects %o"` on the same rows rendered `'config'`, `null`, `1`, `{ maxSize: -1 }`,
  `{ maxSize: NaN }`, `{ enableLRU: 'yes' }`.
- Tuple rows `["a string", "config"]` through `["a string enableLRU", { enableLRU: "yes" }]` with
  `"setConfig rejects %s"` and `(_, input)` rendered `a string`, `null`, `an array`,
  `a negative maxSize`, `a NaN maxSize`, `a string enableLRU`, each callback receiving the
  second column.

`packages/resource/tests/polling.test.ts`
`test.each([false, 0])("refetchInterval %p disables polling")` printed the literal title
`refetchInterval %p disables polling` twice under the same reporter.

Before pinning a title template, render it: copy the block into a scratch `*.test.ts`, run the
verbose reporter, read the printed names.
