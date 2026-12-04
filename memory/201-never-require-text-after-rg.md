---
title: "Never require text after = in rg probes over long tailwind style-module exports; oxfmt wraps the literal after ="
description: "`vp fmt` (oxfmt printWidth-80) breaks a long string export as `export const name =` + a continuation line holding the literal, so a DoD regex `^export const name = ` (trailing space) matches only short literals - anchor `^export const name =` without the trailing space, and write post-delta probes from a formatted sibling line, never from the one-line shape a Files bullet quotes for readability."
tags: [rg, dod, probes, oxfmt, fmt, tailwind, style-modules, registry]
confirmed: 2026-12-04
---

# Why

A DoD pinned to a source line's exact text is satisfiable only in the formatter's canonical shape of that line, because the `vp run lint` gate forces that shape. A long string literal (`export const handle = "mx-auto mt-4 …"`, 133 chars) cannot stay on the `=` line under printWidth-80, so a probe demanding `= ` plus the literal silently excludes the only form that passes lint - and a baseline run cannot reveal it (the baseline count is 0 by design). The worker is left adjudicating a probe against the formatter instead of the code.

# Evidence

`npx vp fmt packages/ui/registry/drawer/drawer-tailwind.ts` rewrote the one-line `export const handle = "mx-auto mt-4 hidden h-2 w-[100px] shrink-0 rounded-full bg-muted group-data-[vaul-drawer-direction=bottom]/drawer-content:block";` to `export const handle =` followed by the literal on its own indented line; `rg -c '^export const handle = '` then matched `drawer-css.ts` (short object argument on the same line) but not `drawer-tailwind.ts` (rg exit 1 on that file), while `rg -c '^export const handle ='` matched both. Every `*-tailwind.ts` carries the wrapped shape for its long exports (`export const base =` + continuation line). Verified 2026-12-04.
