---
title: "Verify docs-site demo islands with playwright against astro preview of a fresh build (dev server only for layout eyeballing)"
description: "Interactive demo verification on the docs site: install docs/node_modules in the worktree, `npm run build` then serve `astro preview --port 45NN`, drive system Chrome via playwright `chromium.launch({ channel: 'chrome' })` from scratch scripts in packages/ui/tests/.tmp/. Rebuild before every probe round - a stale dist silently serves the previous demo source."
tags: [ui, docs-site, playwright, astro, worktree, verification]
confirmed: 2026-12-12
---
# Why

Docs-site demo defects (hydration failures, invisible portaled panels, clipped viewports, zero padding, layout races) are only observable by driving the real built site: `vite.config.ts` runs unit suites in `happy-dom` over `packages/*/tests/` and `plugins/*/tests/`, `scripts/e2e.ts` covers only tutorial `examples/`, and `docs/` has no automated test suite (`docs/AGENTS.md`). Four operational traps make naive probing fail or flake:

1. **`astro dev` races hydration**: `astro dev`'s unbundled module waterfall makes island hydration race layout and event wiring so interactive behavior flips run-to-run (e.g. `navigationMenu` hover-then-click flipping open/closed within 3ms; `messageScroller` `atBottom` initializing false while at-bottom), while `astro preview` over a fresh `npm run build` is deterministic.
2. **Stale `dist/` on preview**: `astro preview` serves static `dist/` directly (`docs/package.json`), so probing preview after demo edits without re-running `npm run build` silently tests the previous source.
3. **Astro 7 agent auto-backgrounding, lockfiles, and default port 4321**: Astro 7 (`astro` `^7.4.13` in `docs/package.json`) auto-backgrounds both `astro dev` and `astro preview` when run by an agent unless `--ignore-lock` is passed, tracks each command via a lockfile (`stop`/`status`/`logs` or `--force`), and defaults to port `4321`. A stale dev daemon serves 500 `FailedToLoadModuleSSR` until `astro dev stop`; an existing background preview server silently short-circuits a plain `astro preview --port 45NN` unless replaced (`--force` / `astro preview stop`) or bypassed (`--ignore-lock`, foreground); parallel worktrees collide on 4321 unless given distinct `--port 45NN`.
4. **Missing `docs/node_modules` in worktrees**: root `package.json` `workspaces` lists only `packages/*` and `plugins/*`, so `.agents/skills/worker/scripts/worktree.mjs` installs only the root workspace and `docs/` lacks `node_modules` until bare `npm install` runs in `docs/`.

# Evidence

- **Repo Playwright and preview conventions**: `scripts/bench/driver.ts` uses `chromium.launch({ channel: "chrome" })`; `examples/astro-islands/playwright.config.ts` uses `channel: "chrome"` with `npm run build && npm run preview -- --port <port> --strictPort --ignore-lock`.
- **Working probe loop**: in `docs/`, `npm run build` -> stop or replace any prior server (`astro preview stop` / `fuser -k <port>/tcp`, or pass `--force` / `--ignore-lock`) -> `astro preview --port 45NN` -> run probe -> rebuild before every re-probe round.
- **Scratch probe path**: `.mjs` probes under `packages/ui/tests/.tmp/` run with bare `node` (resolving root `node_modules/playwright` via walk-up) and must be deleted (directory removed) afterward; neither `.gitignore` nor `vite.config.ts` (`fmt`/`lint` `ignorePatterns`) ignores `packages/ui/tests/.tmp/` (only `packages/ui/tests/cli/.tmp/` is ignored).
- **Verified docs-site integration defect classes**: dead dropdown hydration, popover trigger emptied by HTML parser nested-button fixup, 2px navigation-menu viewport when `--radix-navigation-menu-viewport-width`/`-height` (`packages/headless/lib/navigationMenu.tsx`) went unset, sheet/drawer zero padding, fixed sidebar hidden under docs chrome, and accordion demo island hydration (`docs/src/pages/headless/accordion.astro`, `docs/src/demos/headless/accordion-demo.tsx`).
- **Related headless demo-authoring contracts verified in source**:
  - `packages/headless/lib/messageScroller.tsx`: `Viewport` renders no overflow style of its own (wrapper/demo must supply `overflowY: "auto"` as in `docs/src/demos/headless/messagescroller-demo.tsx`; without it `scrollTop` clamps to 0 and `sync` flips `atBottom` false once content overflows), and default at-bottom threshold is `80` (`threshold ?? 80`).
  - `packages/headless/lib/scrollArea.tsx`: `Viewport` renders no overflow style of its own (demo supplies `overflowY: "auto"` as in `docs/src/demos/headless/scrollarea-demo.tsx`).
  - `packages/dom/lib/internal/render.ts`: `runReactiveChild` calls `clearRegionSpan` on every rerun, so a reactive `.map` child churns every item node on append and breaks scroll stick; render appended rows through keyed `ForEach` (`docs/src/demos/headless/messagescroller-demo.tsx`).
