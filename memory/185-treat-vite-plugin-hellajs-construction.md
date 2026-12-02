---
title: Treat vite-plugin-hellajs construction as validating the target value only; unknown option keys construct silently
description: "viteHellaJS(...) probes the engine with pluginOptions.target alone, so an invalid target value throws at construction but a typo'd or extra option key is dropped without error - a rule or doc claiming 'an invalid option throws' or 'a config that loads has valid options' over-claims for JS configs."
tags: [vite-plugin-hellajs, options, validation, construction, target, probe, vite-best-practices, plugins]
confirmed: 2026-12-02
---

# Why

The wrapper's eager probe forwards one field: `transform("", { filename: "hellajs-validate.js", target: pluginOptions.target ?? "dom" })`. The engine's `validateOptions` does reject unknown keys (`VALID_KEYS`), but an unknown key never reaches it through the wrapper, so `viteHellaJS({ targt: "dom" })`, `viteHellaJS({ target: "dom", extra: true })`, and even `viteHellaJS("dom")` all return the plugin object. Only an invalid `target` value throws, naming the option. TypeScript configs are protected by the `ViteHellaJSOptions` excess-property check; JavaScript configs are not. Any prose or fence comment that generalizes the throw to "any option" misleads a JS-config reader into expecting a fail-fast that never comes.

# Evidence

- `plugins/vite/index.mjs` `viteHellaJS`: `const pluginOptions = options || {}; transform("", { filename: "hellajs-validate.js", target: pluginOptions.target ?? "dom" });` (read 2026-12-02).
- `plugins/compiler/src/pipeline.mjs` `validateOptions`: unknown-key check `if (!VALID_KEYS.has(key)) throw ...`, then `const target = options.target === undefined ? "dom" : options.target; if (!VALID_TARGETS.has(target)) throw new Error(\`[hellajs-compiler] invalid target "${target}" ...\`)`.
- Probe, run from the repo root with `node --input-type=module -e` importing `./plugins/vite/index.mjs` (2026-12-02): `viteHellaJS({ target: "js" })` -> `THROWS: [hellajs-compiler] invalid target "js" — expected "ast" or "dom"`; `viteHellaJS({ targt: "dom" })`, `viteHellaJS({ target: "dom", extra: true })`, `viteHellaJS("dom")` -> `constructed, name= "vite-plugin-hellajs" enforce= pre`.
