---
title: Treat function-valued HellaChildren as fragment carriers
description: "resolveNode returns a carrier DocumentFragment for every function/signal child, so a bare signal ForEach item is multi-node, not single-root."
tags: [dom, ForEach, resolveNode, fragments, reactive-regions]
confirmed: 2026-10-20
---
# Why

Planning DOM work from the `nodeType` of a resolved child without this fact mispredicts behavior. `resolveNode(value)` (`packages/dom/lib/internal/render.ts`) returns a detached carrier `DocumentFragment` holding the reactive region's persistent anchor for ANY function/signal value - a `use` renderer returning a bare signal is a multi-node region item, not a single node, so "items are elements or text nodes" contracts silently exclude live reactive-item returns that two keyed suites exercised.

# Evidence

`packages/dom/lib/internal/render.ts` `resolveNode`: `isFunction(value)` branch builds `anchor` + `carrier` fragment, registers the region effect on the anchor, returns `carrier` (read 2026-10-20).

Corrected 2026-12-02: an earlier second point claimed a signal write outside `batch()` drains effects synchronously (`!batchDepth && flush()`); the current `packages/core/lib/signal.ts` setter calls `propagate` then `scheduleFlush()` (a microtask drain) and no `batchDepth` symbol exists in `packages/core/lib`, so that point was removed.
