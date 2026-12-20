---
title: Re-run the single-callsite rule over every helper a caller collapse orphans
description: "A refactor that unites two or more call sites into one (twin phases folded into a shared function, two runners replaced by one) drops every helper only those sites shared to a single caller — and `guides/code.md` §Functions & Modules forbids a single-callsite helper under 30 lines. Before ticking, list the helpers the removed call sites invoked and re-count their callers; a plan body that still names the helper call inside the collapsed body keeps a one-caller one-liner the rule rejects."
tags: [refactor, single-callsite, helper, caller-count, plan, worker, router, guide]
confirmed: 2026-12-21
---

# Why

A plan written against the pre-refactor tree reasons about the symbols it touches, not
about the caller counts its own delta changes. When the delta collapses N call sites into
one shared path (fold twin phases through one commit function, replace two runners with
one), a helper that was legitimate because N sites called it is left with one caller and
a tiny body. The rule that legitimised it is gone, but nothing in the delta names the
helper, so the plan's body text still routes through it and the worker transcribes the
call faithfully — landing a guide violation the completion audit then flags as rework.
Counting callers is cheap (`rg -c '\b<helper>\(' <file>` = definition + callers) and the
fix is a deletion: inline the expression at its one remaining caller, note the deviation
on the tick (body text, not a signature), and drop the helper's name from every doc row
that listed it.

# Evidence

2026-12-21, `packages/router/lib/internal/resolve.ts`, folding the twin matching phases
(`matchNestedPhase`/`matchFlatPhase`) through one `commitMatch`: before the fold,
`mergeRouteMeta(inlineMeta, routeMeta)` had two callers — one per phase — and a one-line
body (`return inlineMeta !== undefined ? { ...routeMeta, ...inlineMeta } : routeMeta;`);
the contracted body of the new shared `resolveCommit` still routed its `meta` field
through that call. After the fold `rg -c '\bmergeRouteMeta\('` on the file would have
read 2 (definition + the one call in `resolveCommit`) — a single-caller helper under
30 lines against `guides/code.md` §Functions & Modules "Never extract a function called
from exactly one callsite unless it exceeds 30 lines". Inlined as
`ctxMeta !== undefined ? { ...routeMeta, ...ctxMeta } : routeMeta` (same expression);
`rg -n 'mergeRouteMeta' packages/router` → 0; the package `AGENTS.md` `resolve.ts` row,
which had listed "shared `commitMatch` + `mergeRouteMeta`", dropped the name in the same
pass. Gates after the inline: `vp run coverage router` exit 0 (274/274, the same
uncovered arms as before), `vp run lint` exit 0.
