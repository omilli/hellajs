---
title: "Expect a Promise guard to defer with the url option set whenever a window exists: the fork is hasWindow, not config.url"
description: "A Promise-returning before or leave guard blocks (route().pending true, nothing committed) whenever a window exists, even when router() was given url; only a missing window takes the synchronous pass-through, so url-mode-is-sync tests and docs are wrong under happy-dom"
tags: [router, guards, async, ssr, url-option, haswindow, pending, happy-dom, docs, tests]
confirmed: 2026-12-21
---

# Why

The guard JSDoc in `packages/router/lib/types.d.ts` and `packages/router/lib/internal/matched.ts`, the router best-practices rules, and older `router-comparison.md` cells name "SSR `url` mode" or "the server (`url` mode)" as the place a `Promise`-returning `before`/`leave` guard cannot block. The code forks on the absence of `window`, not on the option, so under any DOM test environment (happy-dom in `vp test`) `router({ url, … })` plus an async guard defers exactly like on the client: a test written on the "`url` mode is synchronous" reading fails or waits forever, and a doc worded around `url` misstates the condition. Word docs and skills around "no `window`" or "a server render", never around the `url` option, and never by naming `hasWindow` (user-facing surfaces must not mention the env probes).

# Evidence

2026-12-21, read: `packages/router/lib/internal/matched.ts` `interpretGuardResult` runs `if (result instanceof Promise) { if (!hasWindow()) { result.catch(...); return "pass"; } return { deferred: ... }; }`; `hasWindow` is `@hellajs/core`'s probe re-exported by `packages/router/lib/internal/core.ts`; `config.url` is not read on that path.

Executed the same day with a scratch test under `packages/router/tests/` (deleted after) via `NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test <file>` (happy-dom): `router({ url: "/", routes: { "/x": { before: async () => true, handler }, "/": () => {} } })`, then `navigate("/x")` read `route().pending === true`, `route().path === "/"`, handler runs 0; after one `setTimeout(0)`, `route().path === "/x"`, handler runs 1, `route().pending === false`.
