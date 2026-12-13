---
title: Author skills-check Correct fences self-contained; DOM query callbacks must coerce null to undefined
description: "Correct-position fences in *-best-practices rules are emitted verbatim into tsc modules - every referenced identifier must be declared or a parameter in the fence, and DOM lookups handed to `() => HTMLElement | undefined` callbacks need `?? undefined` (`querySelector` returns null)."
tags: [skills-check, fences, tsc, snippets, best-practices-skills, null-undefined]
confirmed: 2026-12-13
---

# Why

`vp run skills-check` emits every non-Incorrect, executable TS-family fence (`ts`/`tsx`/`jsx`/`typescript`) of a rule file into one scratch module (nested block scopes, merged imports) and compiles it against the real workspace packages under `strict: true` - the fence is typechecked code, not illustrative prose. Two authoring traps red the gate on otherwise-correct teaching examples: (1) free identifiers that "obviously exist" in the reader's app (`panel()`, `overlay()`, `close()`) are TS2304 in the emitted module - wrap the example in a function whose parameters declare them, or declare locals (`document.createElement`); (2) option callbacks typed `() => HTMLElement | undefined` (e.g. `TrapFocusOptions.initialFocus`) reject a bare `querySelector` chain whose type is `HTMLElement | null` (TS2322 under strict) - append `?? undefined`. Incorrect fences are skipped from typechecking by the label discriminator (so their identifiers and types may stay loose), though `checkObjectLiterals` still enforces multi-line object/type/interface literal formatting on them.

# Evidence

- `scripts/snippets/emit.ts` (`emitModules`: TS-family blocks nested in `export async function __doc()`, import union hoisted), `scripts/snippets/tsc.ts` (`typecheckDir`: extends `tsconfig.base.json` with `strict: true`), and `scripts/skills-check.ts` (`checkableBlocks`: drops `block.label === "Incorrect"`, `❌`-marked, external-import, and non-executable blocks; `checkObjectLiterals`: enforces multi-line literal breaks across all rule-file fences, Incorrect included).
- `packages/headless/lib/types/utils.d.ts` defines `TrapFocusOptions.initialFocus?: () => HTMLElement | undefined`.
- `.agents/skills/headless-best-practices/rules/int-outside-getters.md` (arrow parameters for `overlay`/`anchor`/`close`) and `.agents/skills/headless-best-practices/rules/int-trap-focus.md` (`panel.querySelector<HTMLElement>("[data-autofocus]") ?? undefined`): originally surfaced on 2026-11-04 over the 29-rule `headless-best-practices` corpus (`TS2304` for undeclared `overlay`/`anchor` and `TS2322` for `HTMLElement | null` vs `HTMLElement | undefined`); re-verified via `./node_modules/.bin/vp run skills-check` on 2026-12-13 (`checked 13 skill(s), 209 rule file(s), 209 blocks (0 findings)`).
