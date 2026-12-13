---
title: Expect a dead-closure probe to over-match async arrows and illustration fences
description: "The rg pattern `\(\)\s*=>\s*ident\(\s*\)` for dead zero-arg closures also matches `async () => ident()` (the `async` modifier makes the wrapper do work, so the callee cannot go bare unless it is already async) and lines inside `**Incorrect` or ❌ illustration fences (the illustrated counter-example line stays as written; an incidental dead closure elsewhere in an Incorrect fence converts with its Correct-fence siblings, because rules-template.md scopes the fence to the illustrated mistake and enforces style rules on it too); a probe over `.agents/skills/<pkg>-best-practices` reports every kept rule-file line twice, once in `rules/<rule>.md` and once in the compiled `AGENTS.md` mirror, so both belong in an allowlist. Classify each hit before counting CONVERT and KEEP."
tags: [bare-getter, sweep, probe, rg, async, illustration, Incorrect, skills, AGENTS.md, mirror, allowlist]
confirmed: 2026-12-13
---

# Why

A dead-closure sweep counts candidates by arrow shape. Two shapes pass the regex without being
dead closures: an `async () => callee()` arrow (the `async` modifier wraps the callee's result in
a promise, so `mount(loadApp, "#app")` is equivalent only when the callee is already async) and
the counter-example line inside an illustration fence (under a `**Incorrect` label or carrying a
❌ mark), which documents the bad practice under discussion and stays as written. An incidental dead
closure elsewhere in the same fence is not the illustration: it converts with its Correct-fence
siblings, because `.agents/skills/rules-template.md` scopes an Incorrect fence to "the mistake a
competent agent would make" and has `vp run skills-check` enforce style rules on Incorrect fences
too; sweeps have applied both readings (fence-wide keep vs. counter-example-only keep), so name the
exact kept lines rather than the fence. Counting either shape as CONVERT
leaves a line the post-sweep probe keeps printing. Skill corpora double the count: `vp run
skills-build` inlines every `rules/*.md` fence verbatim into the compiled `AGENTS.md`, so a kept
rule line survives in two files; a converted rule line disappears from both only after the
rebuild.

# Evidence

2026-12-06, sweep of `packages/dom` and `.agents/skills/dom-best-practices`: the probe matched
`.agents/skills/dom-best-practices/rules/err-onerror-global.md` `mount(async () => loadApp(), "#app");`
(under `**Incorrect (what is wrong):**`) and the same line at `AGENTS.md:958`; with the rule file
unchanged, `vp run skills-check` reported the compiled artifact fresh (exit 0). The regex
`\(\)\s*=>\s*[A-Za-z_$][A-Za-z0-9_$.]*\(\s*\)\s*(?=[),;}\]]|$)` has no anchor before the `(`,
so it starts matching at the parameter list of an `async` arrow.

2026-12-13, same probe over `.agents/skills/` (`rg -c`): 15 rule-file lines and the same 15 in
the compiled mirrors (dom 1, headless 7, resource 1, router 2, store 4), `vp run skills-check`
exit 0. Both fence readings are visible in the tree:
`.agents/skills/headless-best-practices/rules/layer-modal-arming.md` keeps the incidental
`onEscape(node, () => closePanel());` and `onOutside(() => [node], () => closePanel());` in its
Incorrect fence (lines 25-26, mirrored at `AGENTS.md:597-598`), while
`.agents/skills/router-best-practices/rules/cfg-flat-order-specific-first.md` carries the converted
`"/users/:id": renderUser,` beside the kept `"/users/new": () => renderCreate(),` in its
Incorrect fence (mirrored at `AGENTS.md:69`).
