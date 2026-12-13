---
title: "Async computed traps: Promise-as-value and untracked post-await reads"
description: In an async computed getter, signal reads before the first await ARE tracked; the traps are the cached value being the Promise itself and post-await reads subscribing nothing.
tags: [core, computed, async, reactivity]
confirmed: 2026-12-13
---
# Why

Prose claiming an async computed "never invalidates" or "tracks nothing" is wrong on both counts and misleads anyone writing docs, skills, or tests about async reactivity in `@hellajs/core`. An async function body executes synchronously until the first `await`, so pre-await signal reads link normally and a later write to them re-runs the getter (producing a new cached Promise). The actual failure modes: the node's cached value is the Promise, never the resolved payload, so subscribers receive a promise that never resolves into the graph; and every read after the first `await` resumes outside the restored tracking context (`updateComputed`'s `finally` already ran on the synchronous return), subscribing nothing.

# Evidence

`packages/core/lib/internal/execution.ts` `updateComputed`: runs `computedNode.getter(previousValue)` synchronously under `setCurrentSub(computedNode)`, caches `computedNode.value = newValue` from whatever the getter returns (including a `Promise`), and restores the prior subscriber in `finally`. `packages/core/lib/computed.ts` `computed`: delegates evaluation to `updateComputed` and returns `computedNode.value!`. `packages/core/lib/signal.ts` `signal`: links reads only while `currentValue` is active. JS async semantics: the body executes synchronously to the first `await` and resumes after `finally` has run. Documented in `.agents/skills/core-best-practices/rules/cmp-sync-pure.md` and `packages/core/docs/api/computed.mdx` (§Synchronous Functions Only).
