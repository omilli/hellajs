---
title: "Probe Rollup plugin behavior from examples/bench/node_modules; a bare function in plugins is accepted and registers no hooks"
description: "Rollup is installed only under examples/bench/node_modules (not resolvable from the repo root); probing rollup({ plugins: [fn] }) from there shows a bare function plugin entry is accepted because its .name satisfies Rollup's plugin-name check, registers no hooks, and the build proceeds to fail on module resolution."
tags: [rollup, plugins, plugin-registration, rollup-best-practices, node-modules, probe, skills-check]
confirmed: 2026-12-02
---

# Why

Verifying a claim about Rollup's plugin handling (for example the rollup-best-practices registration rule's "`plugins: [rollupHellaJS]` registers a bare function, so no hooks ever run") cannot ride on `vp run skills-check`: that skill's fences contribute 0 typecheck blocks, so the claim is confirmed by reading the plugin source plus an empirical probe. Locating Rollup cost three failed probes: `require.resolve("rollup/package.json")` from the repo root throws MODULE_NOT_FOUND, and `fd` under the root `node_modules` finds no `rollup` directory, because Rollup is a devDependency of the standalone `examples/bench` only and lives in that example's own `node_modules`. The empirical answer is also non-obvious: Rollup does NOT reject a function in the `plugins` array. A function's `.name` (here `"rollupHellaJS"`) is truthy and passes Rollup's `if (!plugin.name)` check, so the build proceeds with zero hooks registered (the function's own properties carry no `transform`/`load`/`resolveId`) and fails later on module resolution, which is exactly the "transforms nothing" shape the rule describes.

# Evidence

- `examples/bench/package.json` devDependencies: `"rollup": "^4.64.7"`, `"@rollup/plugin-terser"`, `"@rollup/plugin-typescript"`, `"@rollup/plugin-node-resolve"`. From the repo root, `fd -t f -d 7 --full-path -p 'node_modules/rollup/package.json$' node_modules` prints nothing; `examples/bench/node_modules/rollup/package.json` exists (read 2026-12-02).
- `examples/bench/node_modules/rollup/dist/es/shared/node-entry.js` (4.64.7): the hook-collection loop reads `plugin[hookName]` per hook and orders by `hook.order` (`pre`/normal/`post`), else array position; the plugin-name check is `if (!plugin.name)`.
- Empirical, run from `examples/bench` with `node --input-type=module -e` (2026-12-02): `rollup({ input: "src/main.tsx", plugins: [fn], onwarn() {} })` with `fn = function rollupHellaJS() { return { name: "x", transform() {} }; }` threw no plugin-validation error and proceeded to `Could not resolve "./App" from "src/main.tsx"`, proving the entry was accepted and no `transform`/`load`/`resolveId` hook of the returned object ever ran.
