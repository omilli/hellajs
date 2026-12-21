---
name: plan
description: >
  Lay out a plan — one or more tracked, verifiable contracts (files to touch, binary Definitions of Done, blast radius, hard inter-file deps) — before executing non-trivial work. Use when work spans multiple steps or files, when you want a reviewable spec before implementation, or when handed evidence maps from discovery (idea/audit/feature). Produces one file per independently-shippable unit. Use ONLY for non-trivial work; a one-line fix skips planning entirely.
---

# Plan

Turn a goal — or evidence map(s) from discovery — into plan files: contracts `worker` executes by ticking `[ ]` to `[x]`. One file = one independently-shippable unit; inter-dependent units declare it in frontmatter (`depends_on`). plan produces the artifact; `worker` executes it; `idea` may precede (decide *what* before *how*). Governed by prime.

## Escape hatch

Single obvious edit → no plan. Make the change, verify, stop. Don't formalize trivia.

## Phase 0 — Intake

Plain goal or evidence map(s). An evidence map carries: **Gap** (one sentence, phrased as what will be true), **Scope hint** (`surface`/`internal`/`docs`/`config`/`tests` — plan re-verifies `surface`, never trusts the hint), **Citations** (`{ file, anchor, what-it-shows }`; anchors are function/type/heading names, never line numbers), **Type tag** (Code/Tests/Docs/Config). Scope/citations missing → ask; don't plan into fog — every open question becomes a wrong assumption.

## Phase 1 — Decompose into shippable units

**One file = one independently-shippable unit**: lands and reverts alone with the repo green and coherent. Blast-radius boundary = split boundary.

- Cluster by shared blast radius: same files, or one incorrect without the other = ONE unit. Independent radii = SEPARATE units.
- A Surface:yes change's Code+Tests+Docs (Phase 2) are one atomic unit — never split.
- Don't over-split (units that must land atomically = one) or under-split (many tasks glued in one file = distinct units — split so each tracks/reviews/reverts independently).
- Nit batches are the under-split exception: audit findings handed over as a nit batch (each grounded but individually trivial) form ONE sweep unit across their files — per-nit units cost more worktree/merge ceremony than the fixes, and the sweep ships/reverts as a single polish pass. Mark the unit's origin (source audit + section) in its frontmatter prose so the sweep's DoD can cite it.
- Trivia → escape hatch, not a file.

Outcome: 1..N units. N=1 → Phases 2–5 once. N>1 → Phases 2–4 per unit, sibling files in one `plans/<package>/<category>/<topic>/` folder; Phase 5 stitches with deps; Phase 6 writes the set `index.md`.

## Phase 2 — Surface fork (per unit)

Does the work change a package's public surface (exported symbol, field on a caller-passed type, consumed signature, documented behavior)? Read the surface, don't guess:

- Package barrel `packages/<pkg>/lib/index.ts` — the export arbiter and docs barrel.
- dom's typed-surface mirror: `lib/types/nodes.d.ts` + `lib/types/attributes.d.ts` mirror one contract, no import edge — widen both or neither.
- Plugin entries `plugins/<p>/index.mjs`.
- Documented behavior is surface even when types don't move — docs and `{pkg}-comparison.md` describe the contract callers learn.

`yes` → Code + Tests + Docs land together as one atomic unit. A `yes` Docs or Code view may land as a cited no-change conclusion instead of authoring ceremony: the Docs view when the fix makes code match docs already stating the target contract (cites those doc files), the Code view when the fix makes docs match source already stating it (cites those source files); the worker verifies the citations. A cited no-change file is also swept for every other claim describing the changed behavior (`rg` the behavior's symbols in that file): one sentence can state the target contract while another enumerates the pre-delta mechanism (`plans/resource/audit/code` unit 04: `resource-comparison.md` was cited no-change, yet its dedup walkthrough step 3 described the arms the delta changed). `no` → one task of the matching type; Tests/Docs views still appear, justifying absence with a cited reason — a Scope-block line of the form `Surface: no — <cited reason>` plus the Type line satisfies this when the reasoning is one clause (repo convention: plans/docs sets compress there), and the worker treats an absent view as a gate question only when the Scope block carries no reason. No public-surface notion (scripts, agent config, tooling) → Surface `no` by definition.

## Phase 3 — Contract crystallization

Derive each artifact from the project's own rules (guides, lint, config conventions), not authorial intuition:

- **Files** — each file to touch, with a content anchor (function/type/heading + relative position), never a line number. Verify the pair against source (`rg -n -w '<anchor>' <file>` exits 0): a symbol named under a file it does not live in ships a DoD whose post-state is unreachable at that path.
- **Change/delta** — for Surface:yes, the exact signature/shape change + one runnable usage example (if you can't write the call, the design is wrong; the example seeds the Docs task). A delta clause citing repo style or convention carries the measurement that produced it (the `rg` over the package) — an unmeasured style claim inverts silently. A delta premised on type-system behavior probes the usage example itself through a throwaway `tsc` run before the contract is written — probed resolutions and a separately-recorded usage can contradict each other (resolutions the usage cannot compile against), and only compiling the usage catches it.
- **State-wiring deltas** — when a delta attaches state (scope, dispose fn, handler, cleanup) to a DOM node, name the carrier's two properties, verified against the owning code: cleanup eligibility (the removal walk actually discovers state on that node kind) and lifetime (the carrier outlives the code being written). Both live outside the delta's own lines; a green typecheck says nothing about them.
- **Behavioral scenarios** (if tests in scope) — one behavior per scenario, phrased as one test, so `worker` transcribes without re-deciding structure. A scenario that splits or deletes a test names the arms only the old shape reached — a test making two registrations into a lazily-created singleton is the sole coverer of its already-created early return — and carries the replacement scenario: a structural delta is a coverage delta too.
- **Doc updates** (if docs in scope) — owning file/section + the content extending it. A delta sentence asserting behavior (where code runs, what a call returns or throws, what runs in one environment only) carries its verification in Evidence — source citation or executed probe; a sentence moved verbatim keeps its standing, one re-worded or merged is re-graded before the contract is written (`packages/router/docs/patterns/routing.mdx`: a merged "a component `effect` … runs only in the browser" sentence — `effect()` in a component body runs on the server under the ast target — reached a worker, whose executed probe sent the unit back).
- **DoD** — binary items, exhaustive mirror of the contract: every Files entry, scenario, doc update, and delta line → a DoD item. When the Gap names a measurable outcome (a call count, a banned pattern, a construct that must not remain), one DoD item probes the landed result for that outcome — per-file deltas alone can pass green while the stated condition still stands. Nothing goes unchecked. Plus one unconditional gate item on every unit: `vp run lint` exits 0 — coverage runs no lint (§Testing), and a lint-red unit is never done no matter what its DoD otherwise says. Execute every pinned probe from the plan file's own text (extract the fences, run) before handing off and confirm it prints the stated baseline: a probe that cannot be extracted, or prints a different number, is an unsatisfiable DoD. A matching baseline is not enough: the delta must edit the probed file — a post-state count reachable only through a symbol living in another file is unsatisfiable as written. The post-state probe must also pass on a scratch copy with the delta applied — trap 5's procedure, for every probe, not sweeps only: a multi-line `rg -U` pattern pins the delta's own wrapping, so one that assumes a single comment line fails when the delta wraps it over two (`plans/resource/audit/code` unit 04: the DoD regex could not match its own delta). The scratch copy also carries the delta as the style authority prints it — run `vp fmt` on it before probing: oxfmt splits a nested call at printWidth 100, so a single-line pattern over the delta's own call nest (`track\(resource\(`) matched 38 sites on the verbatim copy and 11 after the reflow (`plans/resource/audit/tests` unit 06). Confirm two things a matching count cannot: the probe's file-set glob reaches every file of the surface it names (`glob('a/*/docs/**/*.mdx')` without `recursive=True` drops depth-0 files such as `docs/index.mdx`, and a baseline taken with the same glob hides the hole — assert the set size or spot-check a known file); and a judgment probe's output — a candidate list a task must disposition item by item — is disposition-ready (`file:line` plus the full original line with the match marked; a truncated, code-stripped excerpt hides the candidate inside its own context line and the worker re-derives the list). Triple backticks inside a fenced probe close the fence.

**The DoD trap list** (root AGENTS.md §Core rules points here; this is the authoritative enumeration):

1. **Runnable check, never predicted result.** Each item states a command or verifiable inspection, not an outcome prophecy.
2. **No unverified characterization.** Never append "zero violations" / "no false positives" / "passes on the corpus" for an artifact not yet run — it biases the worker toward confirmation. A load-bearing characterization becomes its own falsifiable DoD check.
3. **Type premises get a probe.** A delta premised on type-system behavior (how a mapping, overload, or inference resolves) carries a throwaway `tsc` probe run before the contract is written — deleted after, assertions cited in Strategy. An unprobed type premise reads as fact until a worker's tsc disproves it mid-execution. The probe runs at the real call sites under their real generics — a scratch file importing the changed module, bindings typed as the target types them (`this[key as keyof T]`, `const ok = isX(x)` reused in a later condition) — never on re-typed concrete shapes: a `T`-deferred indexed access intersected with a predicate shape resolves its members through the constraint (TS2349 on a call through an overloaded member) and an aliased predicate const narrows its subject inside later conditionals (TS2352 on a cast that compiled against the bare type parameter), so a concrete-typed probe of the guarded shapes proves nothing about either.
4. **Tiered tools scope to the enforced tier.** A DoD over a tiered tool (`doc-snippets`) scopes the promise to the enforced tier or names the tolerated informational class from a probe run — "no errors attributed to X" is unsatisfiable when the informational tier structurally carries benign findings (TS-tutorial duplicate-export TS2323/TS2393 under single-module emission).
5. **Sweep DoDs scope to their artifact class.** A repo-wide sweep DoD (`rg <pattern>`) names the artifact class it polices and excludes `plans/**` — the contract quotes the strings it retargets, so the bare pattern matches the plan's own text and can never pass as written. The same collision arrives via sibling tasks: a Docs task required to name the retargeted symbol (file-map rows, doc-sync mentions) makes the bare pattern match a file the plan itself edits — scope the sweep to the artifact class it polices (`-g '*.ts'` for code annotations), never the whole tree. The file-scoped variant: an rg DoD scoped to named files still sweeps the whole file, where legitimate constructs of the same bare kind can sit outside the delta's scope — probe the pattern's match set on the target files before writing the contract, and key it to a structural discriminator of the banned artifact class (the poll loop's `break;` guard, not any `delay(10)`), because a baseline match set exceeding the delta makes the DoD unsatisfiable as written no matter how faithfully the worker executes. The removal variant: a check asserting a string's absence must not search a fixed string that survives inside the unit's own mandated replacement (`$subscribe(key, cb)` contains `subscribe(key, cb)`, so a `-F` removal check can never exit 1 once the delta lands) — key the absence check to a guarded pattern (a char class excluding `$`, or a `| rg -v '\$'` stage) and verify it against the post-delta text. Verify every count predicate, not only removals, the same way (apply the delta to a scratch copy of the target, run the probe there): the baseline run cannot see a count the delta itself moves, as when the replacement reuses a phrase the target already carries elsewhere or adds a second occurrence; record that pattern's baseline in Evidence. The allowlist variant: a KEEP allowlist a later worker must re-print exactly cites each survivor as `file` plus its quoted content, never a bare `file:line` — a sibling unit's uncommitted carry inserts a line and shifts every later number, unsatisfying the "prints exactly" DoD. The cross-unit variant: a count or absence DoD's post-state must be reachable from this unit's delta plus its `depends_on` closure — a target presuming a soft-ordered sibling's unlanded delta (a collapse another unit makes) is unsatisfiable when units execute independently; scope the probe to what this unit removes and name the remainder.
6. **DoD glosses restate the delta, never widen it.** A DoD's paraphrase of the target state ("every `css(`/`style(` call … passes a labeled options object") must be satisfiable by the delta's verbatim output — a gloss demanding more than the delta specifies (labeled options objects when the delta's specified call is unlabeled `style({ color })`) is untickable as written and forces the worker to adjudicate the plan against itself mid-flight. Derive the gloss from the delta's specified shape, term by term.
7. **Numeric DoD thresholds verify their levers' arithmetic.** When a DoD sets a measurable cap (block ≤ N lines, bundle ≤ M kb) and the delta names specific levers, sum the named levers' net against the measured baseline in the probe's own output unit (`rg -n`/`rg -c` count lines, `rg -o` counts matches — a symbol twice on one row is one line) before writing the contract — levers netting short of the threshold hand the worker a plan gap to adjudicate mid-flight. Either name every lever needed to close the gap or set the threshold to what the named levers reach.

## Phase 4 — Strategy per task

2–4 sentences: approach, key decisions, trade-offs rejected. Where design judgment lives so `worker` doesn't re-exercise it. Short — advisory, not a parse target. Add a runnable example if user-facing/API.

## Phase 5 — Cross-task consistency and blast radius

Before finalizing:

- Every code change has matching scenarios; every public delta reflected in doc updates.
- Deps ordered (Code before Tests before Docs; Config wherever its tooling demands).
- Each unit is a vertical slice — resist horizontal (type-)batching across siblings; `worker` finishes one slice before the next.
- **Hard deps only** in `depends_on` — the repo must be red/incoherent without it; soft ordering stays in Strategy prose. Basenames resolve within the topic folder. Inline array form only (`depends_on: [01-foo, 02-bar]`) — the worker runner's depends_on parser accepts nothing else; a YAML block list reads as no deps and silently mis-partitions dependency-connected components.
- Cross-module callers: for every public delta, `rg` importers repo-wide; a broken caller adds a task in that module, or the delta is backward-compatible by construction. A call-site grep is the floor — §Folder structure names the grep-blind surfaces (dom's type mirror).
- Test scenarios follow `guides/tests.md`; name files after the surface it prescribes.
- Surface inventories synced: adding/renaming/removing a public symbol updates the package `AGENTS.md` file map (`file.ts symbol` anchors) and README API lists — add a Files entry or it goes stale.
- A `lib/` change altering behavior a `{pkg}-comparison.md` cell describes re-verifies that comparison doc inside the same unit — snapshots drift silently.
- Coverage DoD reachable: a multi-branch Code delta enumerates each new branch with the scenario that exercises it (a branchless owner is either untestable by design — say so in Strategy — or a missing scenario). Can't reach DoD → widen Tests or relax DoD explicitly; an unsatisfiable contract is a defect. Owners are measured, never attributed by reading test names: the v8 JSON report lists consecutive guard `if`s as separate two-arm branches but lumps `a || b` into one, so write a guard whose arms the DoD claims as separate `if` statements and pin the arms from a scratch-copy report (`plans/resource/audit/code` unit 07: an owner named by reading refetched with `force: true`, and the arm had zero drivers). A Tests-only unit closing existing gaps pins arms, never the text table's line list: `Uncovered Line #s` names every line holding a zero arm and truncates ranges (`...24-136`), so a range copied into the DoD binds arms the enumerated scenarios may not reach — read each zero arm from the istanbul JSON (`--coverage.reporter=json`; a `||`/`??` arm counts operand evaluations: the left arm = evaluations of the whole expression, each later arm = evaluations of that operand) and give every one a scenario (`plans/ssr/audit/tests` unit 02: `head.js` `props !== undefined` and `children !== undefined` false arms sat inside a pinned `124-136` range with no scenario reaching them; the worker added two tests to tick it).

- Set arithmetic stays in `index.md`: a unit DoD states its own effect as an invariant ("unchanged by this unit") and points at the `Tests`-line paragraph instead of re-pinning the running total — siblings revise their counts mid-set, so a per-unit constant is stale at authoring (pinned to the pre-set baseline) and again at the first revision (`plans/resource/audit/code` unit 08: "(273)" against an arithmetic of 293, then 294).

Mismatches → back to Phase 3.

## Phase 6 — Propose, then hand to worker

Write one file per unit to `plans/<package>/<category>/<topic>/<unit>.md` (categories observed: `code`, `docs`, `misc`, `config`; audit-category sets live under `plans/<pkg>/audit/`, written by the audits runner), frontmatter `depends_on: [stems]` (inline array — block lists are unparseable) if hard deps exist. For N>1 also write `index.md`: `# [ ] Plan set: <topic>` aggregate, shared scope, sibling links with one-line descriptions + hard deps; state the dep graph. A set mid-execution lives twice: `bun .agents/skills/worker/scripts/worktree.mjs list`'s `plans=` column names the worktree carrying the set folder, and workers read the carried copies — apply every amendment as the same targeted replacement to the main-tree file and each carried copy, `index.md` included; never copy one over the other (a carried unit file holds its ticks). On approval, hand to `worker` — don't execute yourself unless it was escape-hatch small.

## Worked example

Illustrative contract (option hypothetical; paths and surfaces real — `signal` is re-exported by `packages/core/lib/index.ts` and already takes an options type). Shows a Surface:yes fork landing Code+Tests+Docs atomically, each task with Files/Delta/Strategy and a binary DoD.

```
# [ ] Add `label` to `signal()`'s options

## Scope
- Gap: signals are anonymous in devtools traces; callers cannot attach a debug label.
- Surface: yes — new field on the options type callers pass; `signal` re-exported by
  `packages/core/lib/index.ts`.
- Type: Code + Tests + Docs (atomic — Surface:yes).

## [ ] Code
Files: `packages/core/lib/signal.ts` — `signal` overloads + the options type.
Delta: optional `label?: string` on the options type; stored on the signal node.
Strategy: extend the options object — a new param would shift the overload set.
Default unset preserves behavior. Runnable usage: `signal(0, { label: "count" })`.

- [ ] Options type accepts `label`; value stored on the node.
- [ ] Calls without `label` behave identically to today (overload set unchanged).

## [ ] Tests
Files: `packages/core/tests/signals.test.ts`.

- [ ] A labeled signal stores the label; an unlabeled one leaves it undefined
  (both overload shapes exercised).
- [ ] `vp run coverage core` green with the new scenarios.
- [ ] `vp run lint` exits 0.

## [ ] Docs
Files: `packages/core/docs/api/signal.mdx`.

- [ ] Options table gains the `label` row using the Code delta's runnable call.
- [ ] No claim elsewhere in the doc contradicts the new option.
```

Note the cross-references that make it a contract: every Code branch has a matching Tests scenario; the Docs example is the Code delta's runnable call; every DoD item ties to a contract artifact. `worker` ticks each `[ ]` only with cited evidence.

Run the prime handoff gate; friction signals: intake missing scope/citations re-derived by re-reading source → `feedback`; delta that broke a caller found late in Phase 5 → `memory` (recallable: changing X breaks caller Y); unit split wrong in hindsight → `feedback` (sharpen Phase 1).

## Self-check

Cross-module callers checked for every public delta (grep + the grep-blind mirrors); each task executable from this plan alone; every DoD item tied to a contract artifact, no orphans (the unconditional `vp run lint` gate item excepted — present on every unit); every file a true independently-shippable unit; every `depends_on` a real sibling and a true hard dep; N>1 → `index.md` exists with `[ ]` aggregate + links; test files named per `guides/tests.md`; multi-branch delta → Tests scope reaches the coverage DoD; the seven-trap list audited against every DoD item.
