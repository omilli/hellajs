---
title: ssr lib comments cite ssr test files with stale .ts extensions
description: The parity-invariant comments in packages/ssr/lib (ssr.ts, internal/walk.ts, ssrStream.ts) still cite tests/helpers.ts and tests/*-*.test.ts without the x after ssr-comparison.md was updated to .tsx; every cited ssr test fixture is .tsx.
tags: [ssr, docs-drift, citations, parity-comments, audit-docs, audit-code]
confirmed: 2026-12-13
---
# Why

The ssr package's stale test-citation drift lived in two surfaces, and fixing only the docs surface left the source-comment half rotten: `packages/ssr/ssr-comparison.md` now cites the real `.tsx` paths (`tests/helpers.tsx`, `tests/ssr-async.test.tsx`, `tests/hydrate-integration.test.tsx`), while the same stale `.ts` paths remain in parity-invariant comments in `packages/ssr/lib/`. Source comments sit outside `audit-docs` scope (source belongs to `audit-code`) and survive docs-only citation sweeps; an agent confirming the parity contract from `lib/` comments follows nonexistent `tests/helpers.ts` / `tests/*-*.test.ts` paths.

# Evidence

Probe 2026-12-13: `rg -o 'tests/[A-Za-z0-9.-]+\.tsx?' packages/ssr/lib | sort | uniq -c` shows 7 stale `.ts` citations across 3 files: `packages/ssr/lib/ssr.ts` (`walkChild` parity comment: `tests/ssr-async.test.ts`, `tests/ssr-stream.test.ts`, `tests/helpers.ts`), `packages/ssr/lib/internal/walk.ts` (`walkChildGen` mirrored comment: same trio), and `packages/ssr/lib/ssrStream.ts` (`HS_SWAP_SCRIPT` comment: `tests/ssr-suspense.test.ts`). Actual test files via `fd -e tsx -e ts . packages/ssr/tests | sort`: `bundle.test.ts` is the only `.ts` test file (accurately cited in `packages/ssr/AGENTS.md`); all 9 other fixtures — including `helpers.tsx`, `ssr-async.test.tsx`, `ssr-stream.test.tsx`, and `ssr-suspense.test.tsx` — are `.tsx`. `rg -n 'tests/[A-Za-z0-9.-]+\.tsx?' packages/ssr/ssr-comparison.md` confirms every comparison citation is already `.tsx`. Detection pattern over source (the naive `[a-z-]+\.ts` misses `.test.ts` paths, and package-wide scans must exclude the real `tests/bundle.test.ts`): `rg -n 'tests/[A-Za-z0-9.-]+\.ts([^xA-Za-z0-9-]|$)' packages/ssr/lib`.
