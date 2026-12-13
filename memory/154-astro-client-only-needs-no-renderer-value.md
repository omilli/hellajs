---
title: Astro client:only needs no renderer value when HellaJS is the only renderer
description: "With one renderer registered, Astro resolves a bare client:only island on its own (render/component.js: a single renderer is the default), and examples/astro-islands ships <MouseTracker client:only /> covered by e2e; client:only=\"astro-hellajs\" is optional, and plugins/astro/README.md still presents it as required."
tags: [astro, client-only, renderer, docs, accuracy, readme-drift]
confirmed: 2026-12-13
---

# Why

Docs that repeat "client:only requires the renderer name" teach an unnecessary step and contradict both the astro-islands tutorial and the example app. The integration is exclusive-use (one renderer), which is exactly the case where Astro fills the renderer in itself. Under the docs guide's accuracy precedence, a page states the bare directive as the working form.

# Evidence

`node_modules/astro/dist/runtime/server/render/component.js` (Astro 7.4.0, verified 2026-12-13; same branch in `examples/astro-islands/node_modules/astro/dist/runtime/server/render/component.js` Astro 7.3.5 and `docs/node_modules/@astrojs/runtime/dist/internal/server/render/component.js` Astro 7.4.13): in `renderFrameworkComponent`'s `else` (`metadata.hydrate === "only"`) branch, right after the official-renderer `clientOnlyValues` lookup and before the extension/custom-name fallbacks, `if (!renderer && validRenderers.length === 1) { renderer = validRenderers[0]; }` runs under the comment `Attempt: user only has a single renderer, default to that`. `examples/astro-islands/src/pages/index.astro` renders `<MouseTracker client:only />` and `<NameSync client:only />` with no value, covered in `examples/astro-islands/e2e/astro-islands.spec.ts` by "tracks pointer coordinates inside the mouse tracker box after hydration" and "updates the greeting from the name input through the name sync binding"; `examples/astro-islands/tutorial.mdx` and `docs/src/pages/plugins/astro.mdx` document the bare directive. `plugins/astro/index.mjs` registers one renderer, `addRenderer({ name: "astro-hellajs", ... })`, and documents exclusive use. `plugins/astro/README.md` (and `.agents/skills/astro-best-practices/rules/render-client-only-carries-renderer-name.md`, verified 2026-12-13) still state that `client:only` islands carry `client:only="astro-hellajs"` because Astro needs the renderer name explicitly.
