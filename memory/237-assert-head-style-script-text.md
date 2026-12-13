---
title: Assert head, style, and script text via textContent, not toContainText
description: Playwright's default toContainText/toHaveText walker skips <style>, <script>, <noscript>, and <head> descendants via shouldSkipForTextMatching, polling empty string while the call log prints their text — assert their content via toHaveCount plus locator.textContent().
tags: [playwright, e2e, toContainText, toHaveText, textContent, style-tag, head, shouldSkipForTextMatching]
confirmed: 2026-12-13
---
# Why

Playwright's `expect(locator).toContainText(...)` and `toHaveText(...)` do not
read `element.innerText` by default (`useInnerText` defaults to falsy). Their
default path runs Playwright's `elementText()` walker, which explicitly gates
on `shouldSkipForTextMatching(element)` and returns `""` for `<script>`,
`<noscript>`, `<style>`, and any descendant of `document.head` (including
`<title>`). Meanwhile, Playwright's failure call log formats elements with
`previewNode()`, which reads `element.textContent` directly — so the assertion
times out reporting `Received string: ""` even while the call log prints the
resolved element with its full inner text (e.g.
`<style id="hella-css">button { … }</style>`).

Note that `element.innerText` is not empty for these elements: per the HTML
spec, unrendered elements fall back to `textContent`, so `{ useInnerText: true }`
bypasses `shouldSkipForTextMatching` and reads their text. However,
`locator.textContent()` reads `element.textContent` directly with no skip gate
and matches the repo convention (`guides/tests.md` §Examples e2e): assert
`<head>`, `<style>`, `<script>`, or `<noscript>` content via
`expect(locator).toHaveCount(1)` (when waiting for attachment) plus an explicit
`await locator.textContent()` read.

# Evidence

- `node_modules/playwright/lib/matchers/expect.js` and
  `node_modules/playwright/types/test.d.ts` (Playwright 1.64.1): `toContainText`
  and `toHaveText` forward `useInnerText: options.useInnerText` (undefined by
  default) to `"to.have.text"`, `"to.contain.text.array"`, and
  `"to.have.text.array"`.
- `node_modules/playwright-core/lib/coreBundle.js` (Playwright 1.64.1):
  `expectSingleElement` (`"to.have.text"`) and `expectArray` compute
  `options.useInnerText ? element.innerText : elementText(new Map(), element).full`.
  `elementText()` returns `{ full: "", normalized: "", immediate: [] }` when
  `shouldSkipForTextMatching(element)` is true (`element.nodeName === "SCRIPT"
  || element.nodeName === "NOSCRIPT" || element.nodeName === "STYLE" ||
  document.head && document.head.contains(element)`). `previewNode()` reads
  `element.textContent` directly; `Frame.textContent()` evaluates
  `(injected, element) => ({ result: element.textContent })` without
  `shouldSkipForTextMatching`.
- Live Chrome probe via Playwright 1.64.1 (2026-12-13) against
  `<style id="hella-css">`, `<script id="s">`, and `<title>` in `<head>` plus
  `<style id="body-style">` in `<body>`: `el.textContent` and `el.innerText`
  both returned the full text on all four; default `toContainText(...)` failed
  on all four with `Received string: ""` while printing the resolved element
  text in the call log; `locator.textContent()` returned the full text, and
  `toContainText(..., { useInnerText: true })` passed.
- Repo specs and guide: `guides/tests.md` (§Examples e2e) documents
  `shouldSkipForTextMatching` and prescribes `toHaveCount` + `textContent()`;
  `examples/ssr-islands/e2e/ssr-islands.spec.ts` (`./node_modules/.bin/vp run
  e2e ssr-islands`, 5 passed on 2026-12-13),
  `examples/ssr-routing/e2e/ssr-routing.spec.ts`, and
  `examples/ssr-streaming/e2e/ssr-streaming.spec.ts` assert `#hella-css` via
  `textContent()`.
