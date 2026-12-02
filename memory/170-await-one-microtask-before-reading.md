---
title: Await one microtask before reading a custom element render under happy-dom
description: "Under happy-dom, element() defers a custom element's first mount to a microtask (connectedCallback schedules Promise.resolve().then(() => this._mount())), so a probe that mounts the element and reads innerHTML in the same tick sees only its light-DOM children; await Promise.resolve() before the read."
tags: [happy-dom, element, custom-elements, connectedCallback, microtask, probe-d, docs, verification]
confirmed: 2026-12-01
---
# Why

A Probe D scratch test mounted `<info-card>Hello</info-card>` after `element('info-card', ...)` defined it and read `#app` synchronously: the HTML was `<info-card>Hello</info-card>` with no rendered card, which reads as a broken example although the block is correct. The deferral is deliberate (children are not available until `connectedCallback` returns), and the rendered form appears after one microtask.

# Evidence

`packages/dom/lib/element.ts` `connectedCallback`: the comment "Defer mount to allow children to be parsed" above `Promise.resolve().then(() => this._mount())`. Probe 2026-12-01 under happy-dom: synchronous read `<info-card>Hello</info-card>`; after `await Promise.resolve()` the same read returned `<info-card><div class="card-drokihk">Hello</div></info-card>`.
