---
title: Worktree lint needs standalone installs for ssr examples; seed covers root only
description: "`vp run lint` inside a component worktree fails typechecking examples/ssr-islands and examples/ssr-routing (`Cannot find module 'hono'` / `'@hono/node-server'`) until `npm install` runs inside each example dir — the worktree seed installs the root workspace only."
tags: [worktree, lint, bootstrap, examples, ssr]
confirmed: 2026-12-12
---

# Why

`.agents/skills/worker/scripts/worktree.mjs` (`commandNew`) runs `bun install` at the
worktree root only, which installs root `package.json` `workspaces` (`packages/*`,
`plugins/*`) and never creates `node_modules` inside standalone `examples/*` directories
(`node_modules` is gitignored in `.gitignore`). Root `package.json` `"lint"` runs `vp check`
with `lint.options: { typeAware: true, typeCheck: true }` in `vite.config.ts`, and
`examples/**` is not in `lint.ignorePatterns` (unlike `docs/**`, which is ignored by both
`fmt` and `lint` and therefore does not need `npm install` for lint).

`examples/ssr-islands/src/server.tsx` and `examples/ssr-routing/src/server.tsx` import
`hono` and `@hono/node-server`, which exist only in those examples' own `devDependencies`
and committed `package-lock.json` — not in root `package.json` or root `node_modules/`.
Neither directory has its own `tsconfig.json`, so root `tsconfig.json` typechecks both files
and fails with `TS2307` until `npm install` restores their standalone `node_modules` (zero
git delta against the committed lockfiles).

# Evidence

- `.agents/skills/worker/scripts/worktree.mjs` (`commandNew`): runs `bun install` only at
  `wtPath(slug)`.
- `package.json`: `"workspaces": ["packages/*", "plugins/*"]`; `"lint"` invokes
  `npx vp check && npm run lint:guards && npm run lint:structure`; neither `hono` nor
  `@hono/node-server` is in root dependencies.
- `vite.config.ts`: `lint.options` enables `typeAware: true, typeCheck: true`;
  `lint.ignorePatterns` excludes `docs/**` but not `examples/**`.
- `examples/ssr-islands/src/server.tsx`, `examples/ssr-routing/src/server.tsx` (and their
  `package.json` / committed `package-lock.json`): both import `hono` and
  `@hono/node-server`; neither directory has a local `tsconfig.json`.
- `.agents/skills/worker/SKILL.md` (Step 1½ `Bootstrap (fresh cut)`): documents installing
  standalone `examples/*` upfront for lint and skipping `docs/` for lint.
- `./node_modules/.bin/vp check examples/ssr-islands/src/server.tsx examples/ssr-routing/src/server.tsx`
  exits 0 after typechecking both files (confirming `vp check` reaches them), whereas
  `./node_modules/.bin/vp check docs/src/utils/example-code.ts` exits 2 (excluded by ignore
  rules).
