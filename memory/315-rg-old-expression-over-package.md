---
title: Rg the old expression over the package AGENTS.md before ticking a cited no-change Docs task
description: "A Docs view that lands as a cited no-change verification is checked against user docs, but the package AGENTS.md can still quote the pre-change expression in an invariant one-liner; after a lib/ edit, rg the old expression over packages/<pkg>/AGENTS.md and sync the hit in the same unit."
tags: [worker, docs, agents-md, blast-radius, no-change, invariant-one-liner, package-agents, rg]
confirmed: 2026-12-21
---

# Why

A cited no-change Docs verification passes when the user docs state the target contract and no sentence contradicts it. The package `AGENTS.md` is agent-facing, so a user-doc sweep never opens it, and its invariant one-liners quote exact source expressions. After a `lib/` edit changes such an expression, the one-liner still passes a sentence-level contradiction check while being stale. Left alone it ships as drift, `audit-docs` flags it later, and a second unit is needed to fix one token.

# Evidence

2026-12-21, `packages/ssr`. `packages/ssr/lib/internal/walk.ts` `renderDynamicGen` `case "lazy"` changed from calling a function loader result with `props.props` to `props.props ?? {}` (parity with `packages/dom/lib/Lazy.ts`). The Docs verification cited `packages/ssr/AGENTS.md` `### isDynamic components` `lazy` bullet as stating the target contract; the bullet read "a function result is called with `props.props`". `rg -n 'props\.props' --hidden -g '!.git' -g '!**/dist/**' .` run after the edit listed that bullet next to the changed source line and the dom parity line. A one-token sync to `props.props ?? {}` landed in the same unit; `vp run lint` exited 0 afterwards.
