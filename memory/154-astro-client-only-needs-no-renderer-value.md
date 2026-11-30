---
title: Astro client:only needs no renderer value when HellaJS is the only renderer
description: "With one renderer registered, Astro resolves a bare client:only island on its own (render/component.js: a single renderer is the default), and examples/astro-islands ships <MouseTracker client:only /> covered by e2e; client:only=\"astro-hellajs\" is optional, and plugins/astro/README.md still presents it as required."
tags: [astro, client-only, renderer, docs, accuracy, readme-drift]
confirmed: 2026-11-26
---

# Why

Docs that repeat "client:only requires the renderer name" teach an unnecessary step and contradict both the astro-islands tutorial and the example app. The integration is exclusive-use (one renderer), which is exactly the case where Astro fills the renderer in itself. Under the docs guide's accuracy precedence, a page states the bare directive as the working form.

# Evidence

`node_modules/astro/dist/runtime/server/render/component.js` (Astro 7 installed in `examples/astro-islands`, read 2026-11-26): in the `metadata.hydrate === "only"` branch, after the explicit renderer-name attempts, `if (!renderer && validRenderers.length === 1) renderer = validRenderers[0];` under the comment "Attempt: user only has a single renderer, default to that". `examples/astro-islands/src/pages/index.astro` renders `<MouseTracker client:only />` and `<NameSync client:only />` with no value, and `examples/astro-islands/e2e/astro-islands.spec.ts` "tracks pointer coordinates inside the mouse tracker box after hydration" asserts the hydrated client-only tracker. `plugins/astro/index.mjs` registers one renderer, `addRenderer({ name: "astro-hellajs", ... })`, and documents exclusive use. `plugins/astro/README.md` (read 2026-11-26) states that `client:only` islands carry the renderer name as the directive value because Astro needs it explicitly.
