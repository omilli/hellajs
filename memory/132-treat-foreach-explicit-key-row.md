---
title: Treat ForEach explicit-key row content as frozen snapshots
description: ForEach rows keyed by key extractor, node key, or item.id reuse their live node regardless of item reference, so use-callback reads of plain item properties resolve once and never update on toggle/replace writes.
tags: [dom, ForEach, keyed reconciliation, row content, snapshot, e2e]
confirmed: 2026-12-15
---
# Why

A spec (or a tutorial claim) asserting that an explicit-keyed ForEach row's
class/style/prop recomputes after the item object is replaced will fail no
matter how the list is driven — the row's DOM node is retained by key identity
and its content was resolved against the initial item snapshot. Visible state
that must track per-item changes needs either non-explicit keys (index or
reference-identity re-resolve), per-item reactive state (e.g. a keyed signal
map), or assertions scoped to list composition (counts, filters, stats) rather
than row internals.

# Evidence

`packages/dom/lib/ForEach.ts` (`ForEach`): the reconcile loop marks `key`
extractor (`props.key`), rendered-node `key` (`element.props?.key`), and
`item.id` keys with `explicit = true`; an extractor skips `use` entirely when
`keyToNode.has(key)`, and node-`key`/`item.id` skip `resolveNode` at
`if (element !== undefined && (!node || (!explicit && keyToItem.get(key) !== item)))`
(with prefix/suffix trim also skipping diff on `newExplicit[...] === 1`).
Documented contract: `.agents/skills/dom-best-practices/rules/list-stable-unique-keys.md`
("Explicit-class keys (extractor, node `key`, `item.id`) reuse a live node by
key identity regardless of item reference"; "a retained node keeps the closures
it was built with") and `packages/dom/docs/api/foreach.mdx` ("Changes Flow
Through Signals": "A new item object with the same key does not change what the
node shows, so put changing content in signals inside the item."). Unit tests:
`packages/dom/tests/foreach-keys.test.tsx` (`"extractor reuses the node for a
same-key different-item reference"`, `"key-only reconciliation reuses DOM nodes
and preserves signal children"`). Example & empirical: `examples/todo/src/main.tsx`
keys rows with `key={todo.id}` and replaces toggled items via immutable
`todos().map(...)`; a browser e2e click on a todo checkbox left the row `<span>`
with its initial hash class only (`getComputedStyle(span).text-decoration-line`
stayed `none` across 14 retries) while signal-driven stats, filters, and title
outside rows all updated (`examples/todo/e2e/todo.spec.ts` scopes toggle specs
to those outputs).
