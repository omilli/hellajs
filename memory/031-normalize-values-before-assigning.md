---
title: Normalize values before assigning to textContent
description: Stringify numbers before `element.textContent = v` — happy-dom's setter drops falsy values, so a raw `0` renders nothing where browsers render "0".
tags: [dom, happy-dom, textContent, falsy, test-env]
confirmed: 2026-12-12
---
# Why

Browsers coerce any assigned value to DOMString before the setter runs, so `el.textContent = 0` yields "0". happy-dom's `textContent` setter (Element.js) first removes all children, then appends a text node only `if (textContent)` — a falsy raw value (`0`, `""`, `false`) clears the element and renders nothing. Any fast path that assigns a non-string value to `textContent` silently diverges between the test environment and the browser. Normalize first (`String(v)`, which also keeps `0` truthy as `"0"`); empty-string assignments behave identically in both engines (no child node).

# Evidence

`vite.config.ts` runs tests under `environment: "happy-dom"` (`happy-dom` 20.14.6). `node_modules/happy-dom/lib/nodes/element/Element.js` (`set textContent`, mirrored in `node_modules/happy-dom/lib/nodes/document-fragment/DocumentFragment.js`) removes all `childNodes`, then runs `if (textContent) { this.appendChild(...createTextNode(textContent)); }` — verified directly via `node -e` (`el.textContent = 0` yields `""` with 0 child nodes; `el.textContent = "0"` yields `"0"` with 1 child node; `CharacterData.js` text nodes coerce via `String(data)`). In `@hellajs/dom`, `packages/dom/lib/internal/reactive.ts` `createReactive`'s `.text()` normalizes via `resolveText` (`toText` in `packages/dom/lib/internal/utils.ts`, mapping `0` to `"0"` and `false`/`null`/`undefined` to `""`) before assigning `element.textContent`, and `packages/dom/lib/runtime.ts` `child()` appends `document.createTextNode(String(value))` for numbers (its JSDoc notes happy-dom's `textContent` setter drops falsy values); `packages/dom/tests/mount-binding.test.tsx` `test.each([5, 0])` verifies `0` renders as `"0"` (`./node_modules/.bin/vp run coverage dom` exit 0, 51 files / 521 tests).
