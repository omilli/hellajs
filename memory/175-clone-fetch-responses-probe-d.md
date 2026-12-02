---
title: "Clone fetch responses in Probe D stubs: a repeated reference defeats equality-gated writes"
description: "A node fetch stub whose json() returns the same table object on every call makes every successful fetch write an identical reference, so the signal's equality gate skips the write: key-change effects never fire, readers never re-run, and structuralSharing probes pass trivially (true with or without the option); return a fresh structuredClone per call, as a real server does."
tags: [docs, probe-d, fetch-stub, structural-sharing, equality-gate, signal, sweep, verification, resource]
confirmed: 2026-12-02
---

# Why

Probe D for a data-fetching package stubs `globalThis.fetch` with a per-URL table. When the stub's `json()` hands back the table's object itself, two fetches of the same URL resolve to the same reference. The resource writes the result into a signal, and the signal setter equality-gates on `pendingValue` before propagating and scheduling, so the second write is a no-op: a key-change effect does not re-run, a `computed` over the data never re-evaluates, and a structural-sharing example prints `true` whether or not `structuralSharing` is set. A probe built that way verified three structural-sharing doc blocks trivially and hid a rule-fence claim (that a reader of an unshared computed re-runs on every poll) until the stub returned a fresh `structuredClone(r)` per call, after which the unshared reader re-ran on every poll and the shared one did not.

# Evidence

`packages/core/lib/signal.ts` setter: `if (se ? !se(previousValue, value) : !isEqual(previousValue, value)) { ... propagate(subs, false); scheduleFlush(); }`. 2026-12-02, worktree `../hellajs-wt/plans-code-examples`: with `json: async () => r`, a reader effect over `computed(() => report.data()?.rows ?? [])` printed once after data and never again across two forced polls; with `json: async () => structuredClone(r)` it printed after every poll, and the `structuralSharing: true` twin printed once.
