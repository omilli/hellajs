---
title: Treat skills-check external-import skips as per-fence, not wholesale per plugin skill
description: "vp run skills-check drops typechecking per fence on any non-@hellajs/* from-import (including plugin specifiers), so astro (9/13) and vite (1/7) still typecheck while compiler (0/10) and rollup (0/7) emit zero blocks - and every skill still runs validation, freshness, and object-literal checks."
tags: [skills-check, skills-build, best-practices-skills, plugins, snippets, skip-policy, external-import]
confirmed: 2026-12-13
---

# Why

`scripts/skills-check.ts` `checkableBlocks` drops any TS/JS-family fence (`ts`, `tsx`, `jsx`, `typescript`, `js`) whose `splitImports` statements match `scripts/snippets/emit.ts` `EXTERNAL_IMPORT_RE` (`/^import\s[^"']*from\s+["'](?!@hellajs\/)[^"']+["']/`). Because the negative lookahead admits only `@hellajs/`, every non-`@hellajs/*` `from` specifier triggers the skip — including first-party plugin specifiers (`hellajs-compiler`, `vite-plugin-hellajs`, `rollup-plugin-hellajs`, `astro-plugin-hellajs`) even though all four plugin workspaces are symlinked in root `node_modules/` with `index.d.ts` declarations (`PACKAGES` in `scripts/skills-check.ts` is only a path-mapping list; packages outside it like `@hellajs/headless` and `@hellajs/ui` already resolve via `node_modules`).

Because filtering is per-fence rather than per-skill:

1. Plugin-target skills do not uniformly emit zero typecheck blocks: `compiler-best-practices` (0/10) and `rollup-best-practices` (0/7) contribute zero blocks only because every Correct fence imports a plugin or bundler specifier; `vite-best-practices` typechecks 1/7 (`res-declare-runtime-packages` imports `@hellajs/core` and `@hellajs/dom`); `astro-best-practices` typechecks 9/13 (island, slot, headless, and style rules whose TS/TSX fences import only `@hellajs/*` or nothing — only its 4 `astro/config` + `astro-plugin-hellajs` config rules are skipped). Non-plugin skills hit the same per-fence skip whenever a rule imports a plugin (`ssr-best-practices/rules/server-plugin-on-server-entry.md`).
2. Do not expect zero typecheck blocks for plugin skills as a category — a drop to 0 on `astro-best-practices` or `vite-best-practices` signals an unintended external import or broken label. Conversely, for rules whose real consumer imports are external (such as `compiler`, `rollup`, or config rules), the gap between compiled rule total and checked rule-file count is expected: never add fake `@hellajs/*` imports just to get a fence counted, and verify API/type claims on skipped fences directly against source instead of relying on the type gate.
3. Zero typecheck blocks does not mean validation-only coverage: `skills-check` runs `validateSkill`, `checkObjectLiterals` (multi-line object/type/interface literal breaks across `OBJECT_LITERAL_LANGS` — including `astro` fences and `Incorrect` blocks — over every `SKILL.md` and rule file), and `AGENTS.md` freshness across all skills before typechecking.

# Evidence

- `scripts/snippets/emit.ts`: `EXTERNAL_IMPORT_RE = /^import\s[^"']*from\s+["'](?!@hellajs\/)[^"']+["']/`, `LANGS_TS`, `LANGS_JS`, `splitImports`.
- `scripts/skills-check.ts`: `PACKAGES = ["core", "dom", "css", "resource", "router", "store", "ssr"] as const` (comment notes `headless`/`ui` resolve via `node_modules`), `checkableBlocks` (`EXTERNAL_IMPORT_RE.test(statement)` filter), `checkObjectLiterals` (`scripts/utils/object-literals.ts` `OBJECT_LITERAL_LANGS` = `ts`, `tsx`, `typescript`, `js`, `jsx`, `javascript`, `mjs`, `cjs`, `astro`), `validateSkill`, and `AGENTS.md` freshness comparison against `compileSkill`.
- `scripts/snippets/tsc.ts`: `writeTsconfig(dir, packages, exclude)` accepts `packages` as a parameter and extends `tsconfig.base.json`.
- `plugins/{compiler,vite,rollup,astro}/package.json`, `plugins/*/index.d.ts`, and root `node_modules/{hellajs-compiler,vite-plugin-hellajs,rollup-plugin-hellajs,astro-plugin-hellajs}` symlinks confirm all four plugins expose root `exports["."].types` declarations in `node_modules` — `EXTERNAL_IMPORT_RE` is the sole reason plugin-importing fences are skipped.
- Verified 2026-12-13 via `node ./scripts/skills-check.ts` (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)` across 238 total rule files) and per-skill `checkableBlocks` breakdown: `astro-best-practices` 9/13, `vite-best-practices` 1/7 (`res-declare-runtime-packages`), `compiler-best-practices` 0/10, `rollup-best-practices` 0/7, `ssr-best-practices` 17/18 (`server-plugin-on-server-entry` imports `vite` and `vite-plugin-hellajs`), `ui-best-practices` 16/17 (`theme-import-once-first` has no non-comment body lines after `splitImports`), and all other package skills 100%.
