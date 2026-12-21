---
title: "Isolate a global.window mock probe from listener-count probes in one scratch file: cleanupListener reads window at call time"
description: "Replacing global.window with a mock between a router() init that attached a real popstate/hashchange listener and the next resetRouter()/re-init leaks that real listener — router.ts cleanupListener is `() => window.removeEventListener(eventType, handler)`, resolved against whatever `window` is when it runs, so the removal lands on the mock and the real listener stays; in a scratch file, put a window-mocking probe after every listener-counting probe (or give it its own file), and read a popstate double-fire after such a probe as the leak, not as the behavior under test."
tags: [router, tests, probe, window, mock, cleanupListener, popstate, leak, scratch, listener]
confirmed: 2026-12-21
---

# Why

A scratch probe file that counts `popstate` deliveries in one test and replaces `global.window`
with a plain mock in another test silently corrupts every listener count taken after the mock
test. The router attaches its popstate/hashchange listener through `window.addEventListener` and
records the removal as a closure over the global `window` binding, not over the object it
attached to. While the mock is installed, the next `router()` (or `resetRouter()`) runs that
closure against the mock — `mockWindow.removeEventListener("popstate", handler)` — so a listener
attached to the real window before the mock was installed is never removed. The symptom is a
phantom double-fire (`handler` called `2` times on one popstate) that looks like a detached-
listener bug in the code under test. Observed with the listener-attaching probe first, the mock-window probe second,
and the counting probe third in one file: `popstateAfterReset=2`; reordering so every count was
taken before the mock was installed gave `popstateAfterReset=1`.

# Evidence

Read 2026-12-20: `packages/router/lib/router.ts` `attachListeners` — first statement
`if (hasWindow() && isFunction(window.removeEventListener)) resetListeners();`, run for every mode, so a
re-init (into `mode: "memory"` included) also runs the cleanup against whatever `window` is by then; then,
outside memory mode, `window.addEventListener(eventType, handler); cleanupListener = () => window.removeEventListener(eventType,
handler);` (an arrow over the global binding). `resetListeners()` (same file) is
`cleanupListener?.(); cleanupListener = null;` — also what `packages/router/lib/resetRouter.ts` `resetRouter()` calls. Scratch probe runs under the mid-flight `vp test`
form: with the mock-window probe second in the file, a `router()` → `router()` → `pushState` →
`popstate` sequence reported `2` handler calls and `router()` → `resetRouter()` → `router()` →
`popstate` also `2`; with the mock-window probe moved last, both reported `1`, and
`router()` → `resetRouter()` → `popstate` (before any re-init) reported `0`. The shipped
`packages/router/tests/history.test.ts` "handles browser popstate events" does not hit the leak:
its `beforeEach` resets the router while `window` is still real, so no live real listener exists
when the mock is installed.
