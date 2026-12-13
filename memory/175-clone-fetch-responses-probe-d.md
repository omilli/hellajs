---
title: "Clone fetch responses in Probe D stubs: a repeated reference defeats equality-gated writes"
description: "A node fetch stub whose json() returns the same table object on every call makes every successful fetch write an identical reference, so the signal's equality gate skips the write: key-change effects never fire, readers never re-run, and structuralSharing probes pass trivially (true with or without the option); return a fresh structuredClone per call, as a real server does."
tags: [docs, probe-d, fetch-stub, structural-sharing, equality-gate, signal, sweep, verification, resource]
confirmed: 2026-12-13
---

# Why

Probe D for a data-fetching package stubs `globalThis.fetch` with a per-URL table. When the stub's `json()` hands back the table's object itself, two fetches of the same URL resolve to the same reference. The resource writes the result into a signal, and the signal setter equality-gates on `pendingValue` before propagating and scheduling, so the second write is a no-op: a key-change effect does not re-run, a `computed` over the data never re-evaluates, and a structural-sharing example prints `true` whether or not `structuralSharing` is set. A probe built that way verified three structural-sharing doc blocks trivially and hid a rule-fence claim (that a reader of an unshared computed re-runs on every poll) until the stub returned a fresh `structuredClone(r)` per call, after which the unshared reader re-ran on every poll and the shared one did not.

# Evidence

- `packages/core/lib/signal.ts` `signal` setter: `const previousValue = signalNode.pendingValue; if (se ? !se(previousValue, value as T) : !isEqual(previousValue, value)) { ... propagate(subs, false); scheduleFlush(); }`, with `isEqual` in `packages/core/lib/internal/utils.ts` (`a === b || (a !== a && b !== b)`).
- `packages/resource/lib/resource.ts` `run` / `handleSuccess`: computes `shared = structuralSharing ? structuralShare(untracked(rawData), result) : result` (`packages/resource/lib/internal/structural.ts` `structuralShare`) and writes `rawData(shared)` (`data` is a `computed` over `rawData`).
- Doc and rule targets affected: the three structural-sharing blocks in `packages/resource/docs/api/resource.mdx`, `packages/resource/docs/concepts/resources.mdx`, and `packages/resource/docs/patterns/resource.mdx`, plus `.agents/skills/resource-best-practices/rules/ctl-structural-sharing.md` (`computed(() => report.data()?.rows ?? [])`).
- Node probe against `packages/core/dist/index.js` and `packages/resource/dist/index.js` over 3 forced fetches (`fetch({ force: true })` + `flush()`) with an effect reading `computed(() => report.data()?.rows ?? [])` (2026-12-13): with `json: async () => payload`, the effect ran once and `rows()` kept the same reference for both `structuralSharing: false` and `true`; with `json: async () => structuredClone(payload)`, `structuralSharing: false` ran 3 times with fresh references on every fetch while `structuralSharing: true` ran once and preserved the reference.
