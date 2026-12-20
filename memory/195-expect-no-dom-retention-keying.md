---
title: Expect no DOM retention from keying a nested static ForEach under an index-keyed parent
description: An explicit key on a nested ForEach whose each is a static per-parent-item array is inert while the parent list is index-keyed (fresh parent arrays rebuild every row, inner list included); keying the parent to make the retention real then freezes parent-scoped item flags inside the retained rows.
tags: [dom, ForEach, nested list, index keys, static each, stale closures, calendar]
confirmed: 2026-12-15
---
# Why

Keying an inner `<ForEach each={row}>` to "keep spillover DOM across month
navigation" (or any claim that a keyed nested list retains nodes) does nothing
when the outer list has no key and its items are fresh arrays per update: the
outer walk assigns index-fallback keys, an index key additionally requires the
same item reference, so every parent row re-invokes `use` and rebuilds with a
brand-new inner list. The inner key never reconciles a second time. The only
way to make the retention real is to key the outer list too, and then the
retained inner rows keep the closures they were built with. When an item's
rendered flags derive from the parent scope (the calendar's `outside` and
`disabled` are month-relative while its `key` is only the ISO date), the
retained row shows the previous scope's flags, so what reads as polish is a
stale-render bug. Key a nested list only when its own `each` changes over its
lifetime, and only when every rendered prop either reads reactively or is
invariant under the parent's rebuilds.

# Evidence

`packages/dom/lib/ForEach.ts` (read 2026-12-13): the update walk falls back to
`key = i` when no extractor, node `key`, or `item.id` applies and re-resolves
the node when `!explicit && keyToItem.get(key) !== item`. A retained explicit
key skips `use` entirely. Both halves are pinned by existing tests in
`packages/dom/tests/foreach-keys.test.tsx`: `index-fallback keys re-create the node
when a new item reference lands at the same position` and `extractor reuses
the node for a same-key different-item reference` (the retained node still
shows the old `name`, `A` not `A-prime`). `packages/headless/lib/calendar.tsx` `buildMonth`
returns a fresh `CalendarCell[][]` on every view change and `Grid` renders
`<ForEach each={weeks}>` (no key) wrapping `<ForEach each={row}>` whose `row`
is the outer `use` parameter, a plain array. Empirical, 2026-12-04, a
`vp test` scratch file under `packages/headless/tests/` mounting
`Root > Months > Month > Caption/Nav/Grid` with `defaultMonth: new Date(2025,
0, 1)`, capturing the `[data-date="2025-01-31"] button`, clicking
`NextButton`, `flush()`: with only the inner `key={(cell) => cell.key}`
applied, `grid.contains(before)` was false and a fresh node sat at the same
selector; with the outer rows keyed by `row[0]!.key` as well, `contains` was
true but the retained January-31 cell carried no `data-outside` in February's
grid (the fresh node in the first run carried `data-outside="true"`).
