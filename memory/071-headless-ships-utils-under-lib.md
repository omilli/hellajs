---
title: Headless ships utils under lib/utils and component factories flat; vocabulary is utils/components
description: The headless package's public taxonomy is ui-shaped — the 15 utils (13 dispose-handle functions plus computeAnchorPosition and node-scoped modal) live in lib/utils and import from @hellajs/headless/utils; component factories (.tsx) stay flat at the lib root behind the root barrel; the behaviors/foundations/parts vocabulary is retired.
tags: [headless, utils, components, vocabulary, package-structure, exports-map, subpath]
confirmed: 2026-12-12
---

# Why

The behaviors/foundations/parts tier taxonomy was superseded on 2026-10-30 so the headless section matches ui's vocabulary and reads as one system — nav groups Config/Components/Utils, "behaviors" renamed "utils", "parts" renamed "components", and the foundations tier folded away (`modal` is a util). Users import utils from `@hellajs/headless/utils` (folder barrel) or `@hellajs/headless/utils/<name>`; component factories and static row objects import from the root barrel `@hellajs/headless`. All exported `*Parts` return-type interfaces were renamed `*Components` (`MenuParts` → `MenuComponents`; 25 `*Components` interfaces now in `packages/headless/lib/types/components.d.ts`, zero `*Parts`).

# Evidence

- Structure: `packages/headless/lib/utils/` holds 15 util modules + `index.ts` barrel; 20 component `.tsx` files sit flat at `packages/headless/lib/`; `packages/headless/lib/index.ts` (and `dist/index.d.ts`) re-exports both (56 value exports: 15 utils, 40 component factories/static `*Rows`/standalone components, plus `resetHeadless`, alongside `export type *` from `./types/utils` and `./types/components`).
- Exports map: `packages/headless/package.json` carries explicit `./utils` + `./utils/*` entries (each with `types`, `ssr`, and `import` conditions) alongside `.` and `./*` — the `./*` wildcard maps file-per-file (`./dist/*.d.ts`, `./dist/ssr/*.js`, `./dist/*.js`) and does NOT directory-index-resolve (`./utils` → `dist/utils.d.ts`, not `dist/utils/index.d.ts`); without the explicit entries both tsc and runtime resolution fail.
- Docs/nav: `docs/src/nav.ts` headless section = Config/Components (26)/Utils (15) groups (pure headings, 41 flat `/headless/<slug>` `.astro` pages + 3 `.mdx` config/index pages under `docs/src/pages/headless/`); concept docs `packages/headless/docs/concepts/headless-utils.mdx` + `headless-components.mdx` (wrapped at `docs/src/pages/learn/concepts/`); learn nav entries `Headless-Utils`/`Headless-Components`.
- Coverage scoping: `scripts/coverage.ts` lists `--coverage.include=packages/*/dist/utils/*.js` in `repoFlags()` and `--coverage.include=${root}/utils/*.js` in `scopeFlags()` — moving files into a new dist subfolder silently drops them from measurement unless the include set grows.
