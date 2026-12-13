---
title: Await one microtask before reading a custom element render under happy-dom
description: "Under happy-dom, element() defers a custom element's mount (initial connect and reconnect) to a microtask (connectedCallback schedules Promise.resolve().then(() => this._mount())), so a probe that mounts the element and reads innerHTML in the same tick sees only its light-DOM children; await Promise.resolve() before the read."
tags: [happy-dom, element, custom-elements, connectedCallback, microtask, probe, docs, verification]
confirmed: 2026-12-13
---
# Why

A scratch probe verifying the `<info-card>` example in `packages/css/docs/concepts/styling.mdx` mounted `<info-card>Hello</info-card>` after `element('info-card', ...)` defined it and read `#app` synchronously: the HTML was `<info-card>Hello</info-card>` with no rendered card, which reads as a broken example although the block is correct. The deferral is deliberate (children are not available until `connectedCallback` returns, and `disconnectedCallback` resets `_isInitialized` so reconnects defer the same way), and the rendered form appears after one microtask.

# Evidence

`packages/dom/lib/element.ts` `connectedCallback`: the comments "Defer mount to allow children to be parsed" / "Children aren't available until after connectedCallback completes" above `Promise.resolve().then(() => this._mount())`, with `disconnectedCallback` resetting `_isInitialized = false`. Corroborated by `packages/dom/tests/element.test.tsx` and `packages/dom/tests/element-shadow.test.tsx`, which `await delay()` (`Promise.resolve()` in `utils/test-helpers.js`) after every connect or reconnect before asserting rendered output. Probe `2026-12-13` under `happy-dom` (`20.14.5`) against `packages/css/docs/concepts/styling.mdx` (`info-card`): synchronous `#app.innerHTML` after `mount(<info-card>Hello</info-card>, '#app')` returned `<info-card>Hello</info-card>`; after `await Promise.resolve()` the same read returned `<info-card><div class="card-drokihk">Hello</div></info-card>`.
