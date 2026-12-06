---
title: "Never bare a cleanup return over a let-reassigned callee: the bare form captures the placeholder and the test passes vacuously"
description: "A cleanup returned as `return () => disposer()` is not a dead zero-arg closure when `disposer` is a `let` reassigned after the effect is created (`disposer = effect(runs)`): the first run executes synchronously inside `effect()` before that assignment, so `return disposer` hands core the placeholder no-op as the cleanup while the closure reads the binding at cleanup time; the self-dispose test stays green because the re-run it expects to be skipped is deferred to a microtask drain it never flushes. Keep the wrapper wherever the callee binding is reassigned after capture."
tags: [tests, core, effect, cleanup, disposer, let, late-binding, bare-getter, sweep, vacuous]
confirmed: 2026-12-06
---

# Why

A zero-arg-closure rewrite reads `return () => disposer()` inside an effect body as a wrapper over
a binding and proposes `return disposer`. That is a silent behavior change when the binding is a
`let` that is still reassigned after the effect is created: `effect()` runs the body synchronously
on creation and stores whatever function the body returns as the cleanup, and only then returns the
disposer the caller assigns. The bare form therefore captures the placeholder the binding held
during the first run (a no-op such as `() => {}`), never the effect's real disposer, and the
effect's cleanup no longer disposes it. The wrapper earns its tokens by reading the binding at
cleanup time. The damage is invisible to the test that motivated it: the re-run the cleanup was
supposed to prevent is scheduled for the microtask drain, and a test that asserts the call count
without flushing passes either way. The three wrapper exceptions named in the bare-binding rule
(consuming a parameter, preserving a receiver, composing) do not name this case, so classify by
the binding, not the arrow shape: a `let` reassigned after the capture keeps its wrapper.

# Evidence

Read 2026-12-06. `packages/core/lib/effect.ts` `effect()`: `const result = effectNode.fn();` then
`effectNode.cleanup = isFunction(result) ? result : undefined;` run inside `effect()` before
`const cleanup = () => disposeEffect(effectNode);` is returned, so the body's return value is
captured before the caller's assignment completes.

`packages/core/tests/effect-lifecycle.test.ts` test "cleanup disposing its own effect skips the
re-run": `let disposer: () => void = () => {};`, the effect body `count(); return () => disposer();`,
then `disposer = effect(runs);`, followed by `count(1); expect(runs).toHaveBeenCalledTimes(1);` with
no `flush()`.

Control (2026-12-06): with that one line rewritten to `return disposer;`,
`rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/core/tests/effect-lifecycle.test.ts`
printed `Test Files 1 passed (1)` and `Tests 4 passed (4)`; the line was restored afterwards. The
same test's two `vi.fn` spies over signals consumed by `effect` were converted to
`vi.fn<() => number>(sig)` in the same sweep and stay converted: their consumer calls the mock with
zero arguments.
