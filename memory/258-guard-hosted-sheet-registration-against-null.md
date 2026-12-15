---
title: "Guard hosted-sheet registration against a null sheet: HTMLStyleElement.sheet is null while the host is disconnected, and new WeakRef(null) throws"
description: "`packages/css/lib/internal/sheet.ts` `getSheet` hosted branch reads `el.sheet` right after `host.appendChild(el)`; happy-dom's `HTMLStyleElement.get sheet()` returns `null` when the element is not connected (the HTML spec says the same for a disconnected `<style>`), so `hs` is `null` behind the `as CSSStyleSheet` cast — any per-sheet registration added there must guard on `hs`, because `new WeakRef(null)` throws `TypeError: WeakRef: invalid target` (Node 26). Pre-existing behavior for a disconnected host: no throw, one new `<style>` appended per hosted call (2 after 2 calls), nothing styled."
tags: [css, sheet, host, shadow-root, WeakRef, happy-dom, getSheet, null-guard, probe]
confirmed: 2026-12-15
---
# Why

`getSheet`'s hosted branch casts `el.sheet as CSSStyleSheet` and caches the result; a `<style>` appended to a shadow root whose host element is not in the document has no sheet yet, so the "sheet" is `null`. The write path tolerates it (`upsertRule`/`removeRule` return on `!s`), which is why every connected-host test stays green while any new sheet-keyed registration added after the cast — the `hostedSheets` `Set<WeakRef<CSSStyleSheet>>` is one — crashes on the first hosted call into a disconnected root (a custom element's constructor-time `attachShadow` root before `customElements` connects it is the real-world shape). `new WeakRef(undefined)` throws the same `TypeError`; only objects (and `undefined` on newer engines per `CanBeHeldWeakly`) are weakly holdable targets, and `null` never is. `packages/css/tests/helpers.ts` `createShadowHost()` attaches its host to `document.body`, so the connected-host tests cannot reach the `null` path.

# Evidence

- `packages/css/lib/internal/sheet.ts` `getSheet(id, host?)` hosted branch: `host.appendChild(el); hs = el.sheet as CSSStyleSheet;` followed by the `hostSheets` `WeakMap` set and the `hostedSheets` registration (`new WeakRef(hs)`), now behind `if (hs)`.
- `node_modules/happy-dom/lib/nodes/html-style-element/HTMLStyleElement.js` `get sheet()`: `if (!this[PropertySymbol.isConnected]) return null;` then a per-element cached `CSSStyleSheet` (`this[PropertySymbol.sheet]`, so `.sheet` is object-stable once connected — safe to `vi.spyOn` through `getVarsSheet()`).
- `node -e "new WeakRef(null)"` on Node v26.5.0: `TypeError: WeakRef: invalid target`; `new WeakRef(undefined)`: the same `TypeError`.
- Scratch probe under happy-dom (2026-12-15), `packages/css/tests/` scratch file (deleted after): `const root = document.createElement("shadow-host").attachShadow({ mode: "open" })` (never appended), then `css({ body: { margin: "0" } }, { host: root })` twice.
  - Registration unguarded: `THROWN: TypeError: WeakRef: invalid target`.
  - Source stashed to the pre-change bundle: `THROWN: none`, `STYLE COUNT in detached root after 2 calls: 2`.
  - After the `if (hs)` guard: `THROWN: none`, `STYLE COUNT in detached root after 2 calls: 2` (byte-identical to pre-change; the per-call `<style>` accumulation for a disconnected host is pre-existing and unfixed).
- A passing scratch probe prints no console output under an agent shell (Vitest 5 `MinimalReporter` defaults `silent="passed-only"`); pass `--silent=false` to `./node_modules/.bin/vp test <file>` to read it instead of forcing a failure.
