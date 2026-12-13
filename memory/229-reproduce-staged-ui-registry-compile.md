---
title: Reproduce staged ui registry compile text with applyStyleVariant and inlineTypes
description: "Because `vp run bundle ui` deletes `dist/registry/.src/` in a finally block, call `applyStyleVariant` then `inlineTypes` directly to inspect exact staged lines — or `addComponent` with a minimal `{}` `package.json` when sibling deps are needed for `tsc`."
tags: [ui, registry, bundle, splice, debugging, applyStyleVariant, inlineTypes, addComponent]
confirmed: 2026-12-12
---
# Why

`vp run bundle ui` (`scripts/bundle/registry.ts` `compileRegistry`) stages spliced component canonicals under `packages/ui/dist/registry/.src/<entry>/<style>/<file>.tsx`, runs `tsc --emitDeclarationOnly --declaration` over them, and unconditionally removes `.src/` in a `finally` block — so any `tsc` error citing `.src/<entry>/<style>/<file>.tsx(line,col)` points to a deleted file.

Both `compileFile` (`scripts/bundle/registry.ts`) and `addComponent` (`packages/ui/lib/addComponent.ts`, `lang: "ts"`) run the exact same transform from `packages/ui/lib/internal/transform.ts`: `inlineTypes(applyStyleVariant(canonical, styleModule, style), typesModule)`.

- **Inspect staged bytes and line numbers with zero disk writes:** import `applyStyleVariant` and `inlineTypes` directly from `./packages/ui/lib/internal/transform.ts` under bare `node` (works even without a built `dist/`) or from `./packages/ui/dist/index.js`, pass `packages/ui/registry/<entry>/<entry>.tsx`, `<entry>-<style>.ts`, and `<entry>-types.ts`, and read the exact lines `tsc` saw.
- **Emit a runnable file with sibling deps (`tokens.ts` for `css`, `cn.ts` for `tailwind`) for re-running `tsc`:** call `addComponent(['<entry>'], { dir, style, lang: 'ts', overwrite: true })` from `./packages/ui/dist/index.js` (`scripts/bundle/orchestrate.ts` runs `buildIndividualModules` before `compileRegistry`, so `dist/index.js` already exists after a staged-compile failure). Requirements:
  1. Only a valid `package.json` (even `{}`) in `dir` — `checkPeers` (`packages/ui/lib/internal/peers.ts`) throws only when `package.json` is absent or invalid JSON; missing peers emit a `console.warn` and never block file writes.
  2. No `hella.ui.json` is required — `readConfig` (`packages/ui/lib/internal/config.ts`) falls back to `DEFAULT_CONFIG` (`{ componentsDir: "src/components", style: "css", themeMode: "light", lang: "ts" }`) when absent. `lang` accepts `"js"` or `"ts"` only.
  3. Pass `overwrite: true` on reruns — without it, `copyFiles` (`packages/ui/lib/internal/copy.ts`) skips existing files with a warning. Output lands at `<dir>/src/components/<entry>.tsx`.

# Evidence

- `scripts/bundle/registry.ts` (`compileFile`, `compileRegistry`) and `scripts/bundle/orchestrate.ts` (`buildSinglePackageEntry`): confirm `.src/<entry>/<style>/<file>.tsx` staging, `tsc` emit, unconditional `finally` cleanup, and `buildIndividualModules` preceding `compileRegistry`.
- `packages/ui/lib/addComponent.ts`, `packages/ui/lib/index.ts`, `packages/ui/lib/internal/config.ts` (`readConfig`, `DEFAULT_CONFIG`, `UI_LANGS`), `packages/ui/lib/internal/peers.ts` (`checkPeers`), `packages/ui/lib/internal/copy.ts` (`copyFiles`), and `packages/ui/tests/cli/add.test.ts` (uses `fixtures/empty-app/package.json` with zero dependencies): confirm transform parity, `hella.ui.json` default fallback, warn-only missing peers, and skip-with-warning without `overwrite`.
- 2026-12-12: `node -e` importing `applyStyleVariant` and `inlineTypes` from `./packages/ui/lib/internal/transform.ts` vs `./packages/ui/dist/index.js` over `radio-group` (`css`: 165 lines, `tailwind`: 100 lines) and `button` (`css`: 204 lines, `tailwind`: 54 lines) produced byte-identical output with zero disk writes.
