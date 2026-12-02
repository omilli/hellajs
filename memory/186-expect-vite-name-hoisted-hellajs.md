---
title: Expect Vite to name the hoisted @hellajs/dom/runtime import first in a Failed to resolve import error
description: "Compiled JSX hoists `import { ... } from \"@hellajs/dom/runtime\"` above every user import, and Vite's import-analysis resolves all imports through Promise.all and this.errors on the first rejection, so an undeclared @hellajs/dom surfaces as the compiled specifier even when hand-written @hellajs/core or @hellajs/dom imports are also missing."
tags: [vite, import-analysis, failed-to-resolve, hellajs-compiler, runtime-import, hoisting, dom-runtime, plugins, probe]
confirmed: 2026-12-02
---

# Why

Judging whether an example's "the build fails with `Failed to resolve import \"@hellajs/dom/runtime\"`" comment is accurate needs two facts that are not visible from the source module. First, the compiler places the runtime import at the top of the emitted module, before the user's own imports, so the compiled specifier is the first one Vite tries. Second, Vite does not walk imports sequentially: `vite:import-analysis` maps the import list through `Promise.all` and calls `this.error(...)` inside each callback, so the first promise to reject is the one reported; for bare specifiers that all miss on the same resolve path, that is the first in source order. Together they make the "specifier never written by hand" error the practical first failure even when the module also hand-writes undeclared `@hellajs/*` imports. `on:` directives add a second hoisted import, `@hellajs/dom/features/direct-events`, from the same package.

# Evidence

- `packages/headless/dist/avatar.js` (built artifact, 2026-12-02): line 2 `import { template as _hellaTemplate, mark as _hellaMark, ... } from "@hellajs/dom/runtime";`, line 3 `import "@hellajs/dom/features/direct-events";`, line 4 the user's `import { signal } from "@hellajs/core";`. `plugins/compiler/tests/transform.test.ts` asserts the same order inline (`"import {component as _hellaComponent} from \"@hellajs/dom/runtime\"; import {mount as m} from '@hellajs/dom'; ..."`). The emitter is `plugins/compiler/src/utils/imports.mjs` `RUNTIME_SOURCE = "@hellajs/dom/runtime"` / `ensureRuntimeImport`.
- Vite 7.3.7 at `examples/counter/node_modules/vite/dist/node/chunks/config.js` (Rollup is not resolvable from the repo root; Vite is not either - each standalone example installs its own): `await Promise.all(imports.map(async (importSpecifier, index) => { ... const resolved = await this.resolve(url, importerFile)...; if (!resolved || ...) { ... return this.error(\`Failed to resolve import "${url}" from "${...}". Does the file exist?\`, pos); }` (read 2026-12-02).
- `packages/dom/package.json` `exports` carries `./runtime`, so declaring `@hellajs/dom` resolves both the hand-written `mount` import and the compiled `/runtime` import.
