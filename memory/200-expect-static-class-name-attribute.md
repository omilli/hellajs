---
title: "Expect a static class={name} attribute to inline as a literal in the tailwind splice while a compose region becomes cn()"
description: "In the ui registry's tailwind flavor, `class={name}` on a fixed innard inlines to `class=\"literal\"`, but an `@hella:compose` region becomes `class={cn(\"literal\")}` - the two shapes render the same class string yet produce different generated text, so a DoD probing generated tailwind output for `class=\"sr-only\"`-style literals pins the static-attribute form."
tags: [ui, registry, applyStyleVariant, tailwind, compose, docs-ui, transform, probes]
confirmed: 2026-12-13
---

# Why

Both shapes are legal in a canonical and both reach the DOM with the same class string, so a canonical author or a plan Files sketch can pick either without a visual difference. The generated `docs/src/ui-install/tailwind-jsx/` output differs: a static `class={name}` attribute collapses to the quoted literal (`<span class="sr-only">`), while a compose region is wrapped in `cn(…)` (`class={cn("sr-only")}`) and never collapses. A contract whose Files bullet sketches a compose region while its DoD counts `class="…"` literals is self-contradictory - the worker has to adjudicate mid-flight, and following the Files text literally fails the DoD. The in-repo precedent splits the same way: the breadcrumb and pagination `srOnly` spans are static attributes (`<span class={srOnly}>`), the breadcrumb ellipsis svg is a single-member compose (`[ellipsisIcon]`), and roots that merge the user's `cls` always compose (`[handle, cls]`).

# Evidence

`packages/ui/lib/internal/transform.ts`: `substituteLiterals` builds `collapse = class=(?:\{(${alts})\}|"\$\{(${alts})\}")` and rewrites each hit to `class="literal"`; `wrapComposeWithCn` turns the region's `[` into `cn(` and `inlineComposeMembers` swaps the member for its quoted literal, so a single-member region emits `cn("size-4")`. Generated `docs/src/ui-install/tailwind-jsx/breadcrumb.tsx` carried both shapes (the ellipsis compose as `cn("size-4")`, the span as `class="sr-only"`), and `packages/ui/tests/cli/apply-style-variant-tailwind.test.ts` asserts `<span class="sr-only">` from a `class={srOnly}` canonical. The ui `AGENTS.md` §Registry lists "static `class={name}`/`class="${name}"` attributes" among the tailwind inlining sites. Verified 2026-12-04 against a six-component regen (`node ./scripts/docs-ui.ts dialog sheet sonner sidebar pagination drawer`).
