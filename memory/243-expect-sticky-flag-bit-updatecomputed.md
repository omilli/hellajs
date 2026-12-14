---
title: Expect a sticky flag bit in updateComputed to cost measurable computed re-evaluation speed
description: "Measured 2026-12-14 at e8210bb0 — an EVALUATED (256) flag maintained in updateComputed (entry snapshot, rebuild, commit |=) made computed re-evaluation benches 4–14 % slower (p ≤ 0.0006 over 27 interleaved rounds) while updateComputed's bytecode grew 197 → 267; the operator accepted the cost and it merged the same day (83428f01)."
tags: [core, computed, equals, performance, flags, merge-gate]
confirmed: 2026-12-14
---
# Why

`computed(fn, { equals })` skips its comparator while the previous result is `undefined`, which conflates "never evaluated" with "evaluated to `undefined`". The obvious fix — a sticky `EVALUATED` bit read at entry, carried through the flag rebuilds, and set with `flags |= EVALUATED` at commit — is correct and passes `vp run coverage core` + `vp run lint`, but it is not free: `updateComputed` is Maglev-inlined into hot callers, and the extra load, branch, and read-modify-write showed up as a double-digit regression on computed-heavy micro-benchmarks. A later attempt needs either an explicitly accepted cost or a leaner encoding (fewer bytecodes in the inlined body), and must re-run the bench.

# Evidence

- Before/after builds of `@hellajs/core`: e8210bb0 (before) and e8210bb0 + the flag-bit change (after), `packages/core/benchmarks/signals.bench.ts` at the same commit, 27 interleaved rounds (15 + 12; the second batch in Latin-square order with an inert control), Node 26.5.0, one pinned core.
- Pooled medians (ns/iter before → after, delta, exact one-sided Mann-Whitney p, rounds where after > before): `deep chain (50 deep)` 1900 → 2130, +12.1 %, p < 1e-5, 25/27; `dynamic branch switch` 230.7 → 263.3, +14.1 %, p = 0.00029, 22/27; `simple (write + read)` 45.19 → 49.74, +10.1 %, p = 0.00035, 21/27; `diamond (A -> B,C -> D)` 169.6 → 177.0, +4.3 %, p = 1e-5, 23/27; `skip-update (equal result + flush)` +2.4 %, p = 0.032; the two `Untracked` rows within ±1.2 % (not significant). Per computed evaluation on the chain that is roughly +4 to +5 ns.
- The 24 non-computed rows stayed within −3.3 %…+4.0 % (one, `signalMap/set existing + flush`, at +4.0 % with p = 0.00035 while the inert control showed −0.13 % for it — a build-layout artifact, not code).
- Inert control (baseline + a never-called export before `updateComputed`, 12 rounds): `simple` +4.4 % (11/12), the other computed rows −1.3 %…+3.1 % — so `simple`'s delta is part layout, while the chain, diamond, and branch deltas are the code.
- `node --trace-turbo-inlining signals.bench.ts`: `updateComputed` bytecode size 197 (before) vs 267 (after), `FeedbackVector[30]` vs `[34]`; Maglev reports `Budget used: x/920` and inlines `updateComputed` into the bench closures.
- Bundle size moved 11.07 KB → 11.13 KB (3.87 → 3.89 KB gzipped) per `vp run bundle core`.
- Outcome: reported as a stopped merge at the bench gate; the operator ruled the cost acceptable for merge and it landed on `v2` as 83428f01 (2026-12-14). The cost is real and stays with the code — a leaner encoding would need its own bench.
