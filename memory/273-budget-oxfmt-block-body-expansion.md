---
title: Budget oxfmt block-body expansion when a DoD probes a test body through an -A window
description: "oxfmt always expands a block-bodied function argument (`mount(<div>{() => { throw ... }}</div>)`, 68 chars) across lines, so an `rg -A<N>` DoD window authored against the one-line form misses the assertions after it; author the window against the formatter's output, or bind a named zero-arg getter bare (`{throwAfterReset}`) so the call stays one line."
tags: [oxfmt, formatting, dod, rg-window, test-bodies, block-body, plan, worker]
confirmed: 2026-12-15
---

# Why

A Prettier-compatible formatter never keeps a block body with a statement inside on one
line: `() => { throw new Error("x"); }` becomes three lines even when the whole call fits the
print width. A DoD that proves a test body through `rg -n -A<N> -F 'test("<name>"'` counts
lines from the header, and a contract that spells the body inline (`mount(<div>{() => { throw
new Error("after reset"); }}</div>)`, 68 characters) invites the author to budget the one-line
form. After `vp fmt` the call spans seven lines, the assertions after it fall outside the
window, and the probe fails on a body that matches the contract. Two round-trips go to
re-deriving the body; the unattended alternative is a false "contract mismatch" return.

Two shapes avoid it. Author the window against the formatter's output: run the probe on the
formatted file and set `N` to what it prints. Or keep the reactive child a named zero-arg
getter bound bare (`const throwAfterReset = () => { throw ... }; mount(<div>{throwAfterReset}</div>)`)
— the same scenario, the call stays one line, and the body fits a `-A12` window with a line
to spare. The bare binding is also the house style for zero-arg children.

# Evidence

2026-12-15, `packages/dom/tests/reset-dom.test.tsx`. Written inline per the contract,
`./node_modules/.bin/vp fmt packages/dom/tests/reset-dom.test.tsx` printed:

    mount(
      <div>
        {() => {
          throw new Error("after reset");
        }}
      </div>,
    );

and `rg -n -A12 -F 'clears error-handler registry' packages/dom/tests/reset-dom.test.tsx`
showed the `mount(` call but cut off before `expect(suppressed.errors.length).toBe(1)` (15
lines below the header). Rewritten as the named getter, the same probe printed `mount(<div>{throwAfterReset}</div>);`
at +9 and the `errors.length` assertion at +12; `vp fmt --check` clean on the file,
`vp run coverage dom` exit 0 (53 files, 526 tests), `vp run lint` exit 0.
