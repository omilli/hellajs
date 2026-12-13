---
title: npm install standalone examples before vp lint type-checks them
description: "examples/** sits inside the vp lint type-check surface; a fresh clone or worktree needs `npm install` inside each standalone example or `vp run lint` fails on their unresolvable imports."
tags: [examples, npm, vp-lint, typecheck, worktree, install]
confirmed: 2026-12-12
---
# Why

`lint.options.typeCheck: true` in the root `vite.config.ts` (with `examples/**` outside `lint.ignorePatterns`) makes `vp check` — invoked by `vp run lint` — type-check `examples/**`. Examples are NOT root workspaces (`package.json` `workspaces` = `["packages/*", "plugins/*"]`): each installs standalone from its committed `package-lock.json`, so a fresh clone (CI runs `vp run lint` before `vp run coverage` / `scripts/e2e.ts` `ensureExampleInstall`; `.agents/skills/worker/scripts/worktree.mjs` `commandNew` installs only at the worktree root) leaves example-only deps like `hono` and `@hono/node-server` unresolvable and fails `vp check` with TS2307/TS7006. Run `npm install` inside the failing example dirs; the committed locks make it deterministic. Never install `@hellajs/*` inside an example — it would shadow the root-walk-up workspace links with stale registry copies.

Note the tsconfig fallback: 6 of 9 examples ship a local `tsconfig.json` (`astro-islands`, `bench`, `blog`, `ssr-streaming`, `theme-switcher`, `todo`), while `counter`, `ssr-islands`, and `ssr-routing` ship none. For those three (`ssr-islands` and `ssr-routing` carry `.tsx` app sources; `counter` carries `.jsx` plus `.ts` Playwright files), tsgolint discovers the root `tsconfig.json`, where `strict: true` and `noUncheckedIndexedAccess: true` apply — router param access on `Record<string, string>` (or optional destructured params, as in `examples/ssr-routing/src/app.tsx`) yields `string | undefined` and needs narrowing (`?? ""` or `!`).

# Evidence

- `vite.config.ts` `lint`: `options: { typeAware: true, typeCheck: true }`; `examples/**` not in `ignorePatterns`. `package.json`: `"workspaces": ["packages/*", "plugins/*"]`, `"lint": "npx vp check && npm run lint:guards && npm run lint:structure"`.
- `fd package-lock.json` → root + `docs/` + all 9 examples; `fd bun.lock` → 0; `examples/*/node_modules/@hellajs` absent (all `@hellajs/*` resolve via root `node_modules` walk-up).
- `./node_modules/.bin/vp lint --debug=files examples/` → 63 files across all 9 examples; `./node_modules/.bin/vp check --no-fmt examples/` passes with example `node_modules` installed. Temporarily hiding `examples/ssr-islands/node_modules` fails `./node_modules/.bin/vp check --no-fmt examples/ssr-islands/` with `TS2307` (`hono`, `@hono/node-server`) and `TS7006` (`c` implicitly `any`) in `examples/ssr-islands/src/server.tsx`.
- `fd tsconfig examples/` → 6 files (`astro-islands`, `bench`, `blog`, `ssr-streaming`, `theme-switcher`, `todo`); `tsconfig.json` sets `strict: true` and `noUncheckedIndexedAccess: true`; `examples/ssr-routing/src/app.tsx` narrows optional param with `id ?? ""`.
