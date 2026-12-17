---
title: Trust happy-dom to keep a non-bubbling event from bubble-phase listeners
description: "A `FocusEvent` named `focus` dispatched with no `bubbles` flag on a mounted element reaches a capture-phase `document.body` listener but never a bubble-phase one, so a test that mounts `<input on:focus={handler} />` and asserts one call pins capture-phase delegation without any lib change: it would fail if `on:` registered in the bubble phase."
tags: [happy-dom, focus, non-bubbling, capture-phase, on:, delegation, discrimination, dom, tests]
confirmed: 2026-12-15
---

# Why

`on:` registers one listener per event type on `document.body` in the capture phase, so a delegated `on:focus` or `on:blur` handler fires although `focus` and `blur` never bubble; docs that send the reader to `e:` "for events that do not bubble" are wrong about those two. A test pinning that fact raises the discrimination question (does the pass depend on the capture phase?). happy-dom honors non-bubbling dispatch: a bubble-phase control listener on `document.body` stays at zero calls while the delegated handler is called once, so the test discriminates capture-phase from bubble-phase registration and no source edit is needed to show it.

# Evidence

2026-12-15, a scratch test under `packages/dom/tests/` (happy-dom through the root `vite.config.ts`, run with `node ./scripts/bundle.ts dom --quiet && rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test <file>`): `document.body.addEventListener("focus", bubbleSpy, false)`; `mount(<input id="focus-input" on:focus={focusHandler} />, "#app")`; `document.getElementById("focus-input")!.dispatchEvent(new FocusEvent("focus"))`; `expect(focusHandler).toHaveBeenCalledTimes(1)` and `expect(bubbleSpy).toHaveBeenCalledTimes(0)` printed `Tests 1 passed (1)`. A second scratch run with `on:focus` and `on:blur` counters printed `{"focus":1,"blur":1}`. Source: `packages/dom/lib/internal/events.ts` `setNodeHandler` calls `document.body.addEventListener(type, delegatedHandler, true)`; `delegatedHandler` walks `event.composedPath()` and calls `peekState(element)?.handlers?.[type]` on each element of the path.
