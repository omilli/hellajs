---
title: "Surface vp test probe values through a thrown message: the runner hides console output"
description: "`console.log` from a scratch `*.test.ts` prints nothing under `./node_modules/.bin/vp test`, so a probe that only logs reads as a bare pass with no values; end each probe with `throw new Error(...)` carrying the measured values (or a failing expectation) and read them from the Failed Tests report, then delete the scratch file."
tags: [tests, vp, vitest, console, probes, scratch, output]
confirmed: 2026-12-06
---

# Why

A one-off probe under a package's `tests/` is the sanctioned way to measure runtime behavior, but
the runner's report carries no stdout for `console.log`. A probe written as
`console.log(\`PROBE ${value}\`)` exits 0 and proves only that nothing threw; the numbers that
decide the classification never appear, and the run looks clean. Throwing a message at the end of
the probe makes the report print it verbatim under "Failed Tests" - the exit code 1 is expected
and is the point. Lazy consumers add a second trap: a `computed` that is never read never runs its
getter, so a probe must evaluate the value before measuring.

# Evidence

2026-12-06, a scratch `packages/core/tests/zz-scratch-keep-probe.test.ts` with four
`console.log(\`PROBE ...\`)` statements: `vp test <file>` exited 0 and its 9-line report contained
none of the `PROBE` lines. The same values re-emitted as
``throw new Error(`PROBE K8 wrapperRuns=${n} bareRuns=${m}`)`` appeared in the report as
`Error: PROBE K8 wrapperRuns=1 bareRuns=2`, `Error: PROBE K1-signal wrapper: result="a" a()="a" |
bare: result=undefined a()=undefined spyArgs=[[null]]`. An earlier variant that created
`computed(spy)` without reading it reported `spyCalls=[]` for both forms. The file was deleted
after the run and `git status -sb` showed only the carried memory files.
