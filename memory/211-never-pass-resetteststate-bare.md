---
title: "Never pass resetTestState bare to beforeEach: Vitest forwards (context, suite) into its optional html"
description: "Vitest 5 calls every beforeEach/afterEach hook as (context: TestContext & ExtraContext, suite: Readonly<Suite>), and resetTestState(html = '<div id=\"app\"></div>') declares an optional first parameter that becomes document.body.innerHTML, so beforeEach(resetTestState) hands the TestContext object to innerHTML; keep the prescribed block form beforeEach(() => { resetTestState(); }). In a zero-arg-closure rewrite the expression form is an arg-carrying consumer, not a dead wrapper."
tags: [tests, vitest, beforeEach, afterEach, TestContext, resetTestState, test-helpers, hooks, bare-getter, sweep, happy-dom]
confirmed: 2026-12-06
---

# Why

A zero-arg-closure rewrite reads `beforeEach(() => resetTestState())` as a dead wrapper over a
closure. It is not: the registration is arg-carrying. Vitest hands every `beforeEach`/`afterEach`
hook a `TestContext` and the suite, `resetTestState` takes an optional `html` string that is
assigned to `document.body.innerHTML`, and a DOMString attribute stringifies whatever it is assigned,
so the bare form replaces the `#app` container every hydrate test depends on with the text of a
context object. The expression form is already a drift from the prescribed shape; the fix is the
block form, never the bare reference. The same reading applies to any helper with an optional first
parameter that is registered as a hook or a listener.

# Evidence

Read 2026-12-06 (vitest 5.0.4): `node_modules/vitest/dist/chunks/config.d.QBNYCgFU.d.ts`
`declare function beforeEach<ExtraContext = object>(fn: BeforeEachListener<ExtraContext>, timeout?:
number): void;` and `interface BeforeEachListener<ExtraContext = object> { (context: TestContext &
ExtraContext, suite: Readonly<Suite>): Awaitable<unknown>; }` (`AfterEachListener` is identical);
`utils/test-helpers.js` `export function resetTestState(html = '<div id="app"></div>') {` followed by
`document.body.innerHTML = html;`. `guides/tests.md` §Shared State and Cleanup prescribes "Every
file touching shared mutable state uses exactly:" `beforeEach(() => { resetTestState(); });` -
`packages/ssr/tests/hydrate-integration.test.tsx` follows it; `packages/ssr/tests/ssr-suspense.test.tsx`
carries the expression form and keeps it.
