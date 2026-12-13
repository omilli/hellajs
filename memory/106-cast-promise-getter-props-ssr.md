---
title: Cast Promise-getter props in ssr tests
description: dom's ForEach/Transition prop types reject Promise-returning getters, so ssr tests exercising them cast the prop value (`as unknown as number[]` / `as unknown as boolean`).
tags: [ssr, tests, typescript, foreach, transition, promise, lint, ts2322]
confirmed: 2026-12-13
---
# Why

dom's component prop types are narrower than the ssr runtime reads them: `ForEachProps<T>` declares `each: T[] | (() => T[])` and `TransitionProps` declares `show: boolean | (() => boolean)` (`packages/dom/lib/types/nodes.d.ts`), so a Promise-returning getter (`each={() => Promise.resolve([1, 2])}` or `show={() => Promise.resolve(true)}`) fails typecheck with `TS2322` even though both `renderDynamic` (`packages/ssr/lib/ssr.ts`) and `renderDynamicGen` (`packages/ssr/lib/internal/walk.ts`) cast `meta.props as Record<string, unknown>` and handle Promises at runtime (sync warns via `SYNC_PROMISE_WARN`; async/stream await via `resolveAsync`). A test written without the cast passes `vp run coverage ssr` (Vitest strips types via `vite-plugin-hellajs` without typechecking tests) and fails only at `vp run lint` (`vp check` with `typeCheck: true`).

# Evidence

- Prop types: `packages/dom/lib/types/nodes.d.ts` (`ForEachProps`, `TransitionProps`); untyped runtime reads: `packages/ssr/lib/ssr.ts` (`renderDynamic`) and `packages/ssr/lib/internal/walk.ts` (`renderDynamicGen`).
- Established cast sites: `packages/ssr/tests/ssr-async.test.tsx:53` (`each={() => Promise.resolve([1, 2, 3]) as unknown as number[]}`), `:64`/`:75` (`show={() => Promise.resolve(...) as unknown as boolean}`), `packages/ssr/tests/ssr-stream.test.tsx:91`, and `packages/ssr/tests/ssr.test.tsx:340`/`:361` (sync-warn scenarios).
- Verified 2026-12-13: uncast `ForEach`/`Transition` Promise getters fail `vp check` with `typescript(TS2322)`; with casts in place, `vp run coverage ssr` passes (230/230 across 9 test files) and `vp run lint` exits 0 (0 errors).
