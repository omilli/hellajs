---
title: "Never bare a cleanup return over a let-reassigned callee: the bare form captures the placeholder no-op as the cleanup"
description: "A cleanup returned as `return () => disposer()` is not a dead zero-arg closure when `disposer` is a `let` reassigned after the effect is created (`disposer = effect(runs)`): the first run executes synchronously inside `effect()` before that assignment, so `return disposer` hands core the placeholder no-op as the cleanup while the closure reads the binding at cleanup time; a test that reads its mock count straight after the write stays green either way, because the re-run the cleanup was meant to skip is deferred to a microtask drain, and only a `flush()` between the write and the count exposes the bare form. Keep the wrapper wherever the callee binding is reassigned after capture."
tags: [tests, core, effect, cleanup, disposer, let, late-binding, bare-getter, sweep, vacuous]
confirmed: 2026-12-14
---

# Why

A zero-arg-closure rewrite reads `return () => disposer()` inside an effect body as a wrapper over
a binding and proposes `return disposer`. That is a silent behavior change when the binding is a
`let` that is still reassigned after the effect is created: `effect()` runs the body synchronously
on creation and stores whatever function the body returns as the cleanup, and only then returns the
disposer the caller assigns. The bare form therefore captures the placeholder the binding held
during the first run (a no-op such as `() => {}`), never the effect's real disposer (a later
re-run would capture it, but only after the extra run the cleanup existed to prevent), and the
effect's cleanup no longer disposes it. The wrapper earns its tokens by reading the binding at
cleanup time. The damage is invisible to a test that asserts the call count without flushing: the
re-run the cleanup was supposed to prevent is scheduled for the microtask drain (`scheduleFlush`
in `packages/core/lib/internal/scheduler.ts` queues `queueMicrotask`), so the unflushed count
reads the same under either form; a `flush()` between the write and the count makes it visible —
the bare form re-runs the effect and the count reads 2. The three wrapper exceptions named in the
bare-binding rule (`guides/code.md` §Code Rules → Templates: consuming a parameter, preserving a
receiver, composing) do not name this case, so classify by the binding, not the arrow shape: a
`let` reassigned after the capture keeps its wrapper.

# Evidence

Read 2026-12-06; re-verified 2026-12-13 (source and test then unchanged) and 2026-12-14 (source
unchanged; the test reads its count after a `flush()` since then).
`packages/core/lib/effect.ts` `effect()`: `const result = effectNode.fn();` then
`effectNode.cleanup = isFunction(result) ? result : undefined;` run inside `effect()` before
`const cleanup = () => disposeEffect(effectNode);` is returned, so the body's return value is
captured before the caller's assignment completes. `packages/core/lib/internal/scheduler.ts`:
`executeEffect` runs the prior cleanup before a re-run and stops on `if (!effect.flags) return;`
(cleanup disposed the effect); `disposeEffect` sets `effect.flags = NONE`; `scheduleFlush` defers
the drain to `queueMicrotask`, so a `toHaveBeenCalledTimes(1)` read directly after `count(1)`
cannot observe a re-run under either form; the test's `flush()` between the two is what lets the
read observe it.

`packages/core/tests/effect-lifecycle.test.ts` test "cleanup disposing its own effect skips the
re-run": `let disposer: () => void = () => {};`, the effect body `count(); return () => disposer();`,
then `disposer = effect(runs);`, followed by `count(1); flush(); expect(runs).toHaveBeenCalledTimes(1);`.

Control: with that one line rewritten to `return disposer;`,
`node ./scripts/bundle.ts core --quiet && rm -rf node_modules/.vitest-cache && NODE_OPTIONS=--expose-gc ./node_modules/.bin/vp test packages/core/tests/effect-lifecycle.test.ts`
printed `Test Files 1 passed (1)` and `Tests 4 passed (4)`, identical to the wrapper form's
baseline, while the test read its count unflushed (2026-12-06, reproduced 2026-12-13); with
`count(1); flush();` in place (2026-12-14) the same counterfactual fails: `Tests 1 failed | 5
passed (6)`, `AssertionError: expected "vi.fn()" to be called 1 times, but got 2 times`. The line
was restored afterwards in both runs. The same file's two
`vi.fn<() => number>(sig)` spies over signals (its two `separate`-effect tests) were converted in
the same sweep and stay converted: `effect` calls its function with zero arguments. The type
argument is the `guides/code.md` §Code Rules → Templates rule: a bare signal through a generic
`() => T` parameter (`vi.fn(s)`) infers `T` from `Signal<T>`'s setter overload (`packages/core/lib/types.d.ts`).
