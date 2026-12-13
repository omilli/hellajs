---
title: Fmt passes strand docs-ui generated roots stale until a full regen runs
description: "`docs/src/components/ui/` and `docs/src/ui-install/` are fmt-ignored and only byte-exact against the CURRENT ui registry, so any registry reformat (e.g. a repo-wide fmt pass) leaves committed copies stale until a full `vp run docs-ui` runs."
tags: [docs-ui, ui, generated, fmt, drift, registry]
confirmed: 2026-12-12
---
# Why

`vp run format` (`vp fmt`) formats `packages/ui/registry/**`, while `vite.config.ts` excludes `docs/**` via `fmt.ignorePatterns` and neither `lint:guards` nor CI checks docs-ui freshness. Because `scripts/docs-ui.ts` emits raw spliced `.tsx` via `addComponent` verbatim from `packages/ui/registry/` without formatting, any reformat of registry source silently strands `docs/src/components/ui/` and `docs/src/ui-install/{css-jsx,tailwind-jsx}/` stale until a full no-arg `vp run docs-ui` runs.

A named-entry regen (`vp run docs-ui <entry>`) skips pruning and rewrites only that entry's three `.tsx` files plus `docs/src/components/ui/tokens.ts`, so formatting staleness in other entries stays hidden until regenerated — then surfaces as unwanted diffs that look like generator regressions. Before absorbing regenerated files into a scoped change, diff them for actual source/splice changes (component logic, styles, types) versus pure formatter churn; if a change must stay scoped, revert unrelated stale entries and land a full `vp run docs-ui` regen as its own change.

# Evidence

- `vite.config.ts` (`fmt.ignorePatterns`): ignores `docs/**`, does not ignore `packages/ui/registry/**`. Verified: `npx vp fmt --check packages/ui/registry/button/button.tsx` exits 0 (matched); `npx vp fmt --check docs/src/components/ui/button.tsx` exits 2 (all matched files excluded by ignore rules).
- `packages/ui/lib/loadRegistry.ts` (`REGISTRY_DIR`), `packages/ui/lib/addComponent.ts`, `scripts/docs-ui.ts`: `addComponent` reads `packages/ui/registry/` directly and writes spliced canonical TSX byte-exact into `docs/src/ui-install/{css-jsx,tailwind-jsx}/<name>.tsx` and `docs/src/components/ui/{<name>.tsx,tokens.ts}` (59 components, 178 files on full regen; only named entries + `tokens.ts` on scoped regen).
- `package.json` (`lint`, `lint:guards`) and `.github/`: no guard verifies docs-ui freshness against `packages/ui/registry/`.
- Historical instance: commit `f942a959` (2026-10-16) reformatted 137 files under `packages/ui/registry/**` under oxfmt while `docs/**` stayed ignored (only `docs/src/components/ui/tokens.ts` changed), causing `vp run docs-ui button` to emit formatting-only diffs until commit `7191724a` (2026-10-25, `docs(ui): refresh components`, 158 files) ran the full regen; full comparison of all 59 components + `tokens.ts` (178 files) against `packages/ui/registry/` reports 0 diffs.
