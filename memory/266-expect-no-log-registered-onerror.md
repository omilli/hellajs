---
title: Expect no log from a registered onError handler returning null
description: "A registered @hellajs/dom onError handler that returns null triggers no console.error: the [dom] log runs only when no handler is registered, on the infinite-loop guard, or when a handler itself throws"
tags: [dom, errors, onError, console.error, null, dispatchError, logging, docs, tests, probe]
confirmed: 2026-12-17
---

# Why

`@hellajs/dom` dispatches an error through the registered `onError` handlers, and a handler that returns `null` means "no UI change from me", not "log it". Only three paths call `console.error`, and a registered handler's `null` return is none of them. A reader who returns `null` expecting the error to reach the console sees silence, a test asserting one captured `console.error` call after a registered `null` return reads `0`, and a doc sentence promising a log misleads anyone who relies on the console to see swallowed errors. Log inside the handler when a log is wanted, or leave `onError` unregistered for the default `console.error` path.

# Evidence

Source, 2026-12-17, `packages/dom/lib/features/errors.ts` `dispatchError`: `console.error("[dom]", error)` runs inside `if (handlers.size === 0)` only; with handlers registered the loop returns the first non-null result, else `return null` with no log. The other two `console.error` sites on that path are the infinite-loop guard (`[dom] Error during error handling - preventing infinite loop:`) and the handler-threw catch (`[dom] Error handler threw:`).

Scratch test, 2026-12-17 (happy-dom through the root `vite.config.ts`; run with `node ./scripts/bundle.ts dom --quiet && rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test <file> --silent=false`; deleted after). `const suppressed = suppressConsole(); const handler = vi.fn(() => null); onError(handler); mount(<div>{() => { throw new Error("boom"); }}</div>, container);` printed `handler calls=1 console.error calls=0`. The same mount with no handler registered printed `console.error calls=1`.

Text stating the opposite as of 2026-12-17, all pre-existing: `packages/dom/docs/api/onerror.mdx` carries "Return a node to render fallback UI, or `null` to log only." in its `## Basic Usage` lead and the row "`null` or `void` | Logs the error, no UI change" under `### Return Values Decide the UI`; the test name `handler returning null logs error without UI change` in `packages/dom/tests/error.test.tsx` asserts the handler call count only, never a log.
