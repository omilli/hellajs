---
name: worker
description: >
  Execute a plan task-by-task, faithfully. Respect inter-file dependencies (refuse to start a file whose deps are unfinished), verify each task is needed, enforce the surface fork gate, establish a green baseline, make the change, run type-appropriate verification, and tick each Definition of Done only with cited evidence — no note, no tick; on completion, runs the tiered audit pipeline with a one-pass in-contract redo. Plan-file runs execute inside a per-component worktree seeded by `worktree.mjs` (provision or re-enter the named slug; inline plans run in-tree) and end delivered for merge. Use when working through a plan or contract produced by the `plan` skill, or any explicit task-contract with binary checks. Use ONLY when such a contract exists.
---

# Worker

Execute a plan task-by-task. The plan is the contract: shared scope + typed tasks, each with Strategy and a binary DoD. Verify everything — never assume a task is correct. Project rules (guides, lint, config) are the source of truth, not a passing typecheck; green does not override a rule violation. On verification failure: debug methodically (isolate, read the full error, one-line hypothesis, root cause, re-verify) — never patch symptoms. Governed by prime.

## Step 0 — Dependency gate (if the plan file has deps)

Frontmatter `depends_on: [sibling, ...]` → resolve each to a sibling file in the folder, read its top marker — when a worktree already carries the set folder, its unit copies are authoritative (durable ticks; the main-tree copy trails until merge). Any dep still `[ ]` → **blocked**: don't start; report "blocked on <dep>"; pick an unblocked file or hand back to the orchestrator. Never execute a blocked file; never tick around a missing dep.

Then slice vertically: finish the current unit — every task ticked, top marker `[x]` — before starting a sibling. Horizontal (type-)batching defeats the unit boundary; only a hard `depends_on` block justifies setting a unit down mid-flight.

**Component partition (multi-file sets).** Partition the set into dependency-connected components (transitive `depends_on` closure). One component worktree per component (Step 1½); units run sequentially inside it in `depends_on` order. Components may run in parallel iff no cross-component `depends_on` edge AND their Files lists are disjoint beyond the carry-set (plan-set folder and `memory/` are protocol-owned shared state, excluded). Never edit the set's `index.md` inside a worktree — carried copies are stale; the merge runner recomputes the aggregate.

Inline plan / no frontmatter / no deps → skip this gate (single-unit plan).

## Step 1 — Read the contract, run the fork gate, verify the task is needed

### Fork gate (before any work)

Parse the scope block. **Surface: yes** → Code + Tests + Docs tasks must all exist. One exception: a view concluding "no change" that cites files already stating the target contract — a Docs view cites doc files, a Code view cites source files; verify the citations against the files (verified citations satisfy the gate; the coverage exists). Missing task without that exception, or citations that don't verify → structurally invalid: leave every box `[ ]`, note *"Surface: yes but missing [Code|Tests|Docs] task — invalid plan, return to `plan`"*, stop. **Surface: no** → Tests-view and Docs-view must carry cited reasoning; either absent → same rejection. Fork violation → back to `plan`, never forward.

### Verify the task is needed

- **Already correct** (desired state exists) → no change; confirm checks pass; tick every DoD `[x]` citing evidence.
- **Valid, work needed** → Step 2.
- **Invalid** (premise wrong / Strategy conflicts with project rules) → leave every box `[ ]`, note exactly why. Never silently skip.

## Step 1½ — Provision the component worktree (plan-file runs)

Plan-file runs execute in an isolated worktree — the main tree routinely holds unrelated in-flight units that must never leak into execution or baseline, and rollback of a component is then just `clean`. Inline plans skip this step, run in-tree.

**Slug.** Orchestrated runs receive it in the prompt. Standalone sessions: one component → set slug (set folder path, `-`-joined) + the component's first unit stem; the whole set in one worktree → the plain set slug, never a component stem — the merge runner resolves a whole-set-slug carrier as one entry, but a component-shaped slug holding multi-component delivered ticks is an ambiguous anomaly it excludes (merge it manually).

**Re-enter before provisioning.** Check `bun .agents/skills/worker/scripts/worktree.mjs list` / `… status <slug>`: an existing worktree with that slug, a recorded baseline, and this set's plan folder carried → re-enter and continue — ticks in its unit copies are durable progress, never redone. Key on the slug (under split mode several worktrees carry the full set folder). **Base drift:** a cut pins the base commit, so a fix landing on the base branch after the cut is invisible in the worktree — dist rebuilt from stale source verifies stale behavior, and probes lie (plans-ui-code-reactive-items-family unit 01: the dom key-render-skip fix landed on v2 mid-set; the plan's mechanism probed broken against the stale dist until re-provision). Before executing any worktree, fresh cut or re-entry (a merge runner landing components on the base stales a cut between `new` and the first command), `git rev-list --count HEAD..<base-branch>` inside it: non-zero AND the new commits touch the unit's import/verification graph → re-provision from the updated base; a pristine worktree (`git status --porcelain` empty) needs no snapshot, only `clean` + `new`. A shared carrier holding sibling deltas is re-provisioned only when the drift touches `packages/*/lib` (stale `dist/`, lying probes); a drift confined to tests, docs, and config is predicted instead — `git write-tree` → `git commit-tree <tree> -p HEAD` (dangling) → `git merge-tree --write-tree --name-only <base-branch> <commit>`: exit 1 names each conflicting file, no ref moves, no worktree write — and the named conflicts are reported for the merge runner. `<base-branch>` is the branch name, never `status`'s `baseline=` sha — that seed is a parentless `commit-tree` commit, so a commit range from it is the whole history. `clean` runs `worktree remove --force` with NO dirty guard — a mid-set worktree (delivered-but-unmerged units staged) is destroyed by the literal `clean` + `new`. Snapshot first, restore after: `worktree.mjs diff <slug>` captures the staged delta (plans/ and memory/ carries included where git-tracked); copy the plan-set folder separately (gitignored — the diff never contains plan ticks); `clean`; `new`; `git apply -3` the captured patch inside the fresh worktree (never read the exit status after piping apply output — resolve the reported conflicts, then verify restore parity: staged file list vs the pre-clean manifest, untracked files present); re-copy the plan folder over the seeded carry. Zero worker-authored work lost; the re-provisioned baseline then contains the updated base, so the component delta stays clean for merge. Rename-heavy deltas (moves/splits) snapshot better as a commit: `git add -A && git commit` on the wt branch plus a backup ref (objects survive `clean`), then `git cherry-pick <ref>` in the fresh worktree — rename-aware 3-way with real conflict stages, where `apply -3` is rename-blind (the same patch hazard `merge` rejects patch fallbacks for). Unstage the seed's staged memory carry first (`git restore --staged memory/<carried files>`) — the cherry-pick sequencer refuses a dirty index. Run `clean`/`new` from the MAIN tree: the session shell usually sits inside the worktree being removed, and a deleted cwd bricks every later bash call (recover by recreating the directory through the write tool, then continue from the main tree). Never provision a duplicate — `new` refuses on collision by design. A named unit absent from the carried set folder (authored in the main tree after the cut) → copy it in from the main tree's set folder before executing: the plan folder is protocol-owned, so the copy is not component delta.

**Premise carry check (before executing).** The seed carries committed state only — a plan authored against uncommitted main-tree source (tests, lib files, exports it cites as existing) fails its own premises inside the cut. Before executing, verify every file the plan's Files/tests reference exists in the worktree; a missing referenced file means the batch it depends on is uncommitted on the base branch — stop and sequence that landing first (operator-approved commit on the base, then `clean` + `new` re-provision), never hand-carry foreign deltas into the worktree.

**Provision.** The set folder exists only in the main tree until `new` — an orchestrator prompt citing `<wt-root>/plans/…` names the post-seed location; resolve the plan in the main tree pre-provision, never treat the ENOENT as a missing plan. `bun .agents/skills/worker/scripts/worktree.mjs new <slug> --plans <set-folder>` (base `v2` default). Cuts clean from the base, carries exactly the plan-set folder (never committed, so a cut has none) and the uncommitted `memory/` delta, records the post-seed baseline; `diff`/`commit` are baseline-relative, so unchanged carries are invisible. The seed's install runs on the pre-pi bun toolchain and writes only gitignored lockfiles — install drift, never component delta; a unit needing a lockfile delta lists `package-lock.json` in Files. `node_modules` is already installed, so guards run unaffected.

**Inside the worktree** (`../hellajs-wt/<slug>/`): every remaining step executes there — the shell's cwd persists wherever the last bash call left it (a composite command that `cd`s mid-command leaves it there, and the harness may reset it between calls), so every worktree bash command carries its own absolute `cd <abs-path>/hellajs-wt/<slug> &&` prefix — a relative `../hellajs-wt/<slug>` prefix breaks after any drifted call — and file tools take absolute worktree paths; invoke `vp` as `./node_modules/.bin/vp` from the worktree root (bare `vp` is not reliably on PATH across bash calls); a main-tree write from a worktree step is pollution — revert it immediately. Paths, edits, and verification address the worktree (`cd ../hellajs-wt/<slug> && vp run coverage <pkg>`); ticks land on the worktree's unit copy. Never commit inside (staging permitted — `diff` needs it); never edit the set's `index.md`.

**Bootstrap (fresh cut).** A worktree ships no gitignored `dist/` outputs: build a package's dependency dists before its own — one invocation per package, `vp run bundle core && vp run bundle dom && vp run bundle css` before `vp run bundle ui` (the bundle script takes a single positional package; extra names are silently ignored — the registry `.d.ts` typecheck resolves `@hellajs/*` through built dists), Workspaces owning their own `node_modules` need their own `npm install` before any build inside them (`docs/`, the standalone `examples/*`); for lint install EVERY standalone example upfront (one loop over `examples/*`): type-aware lint resolves example deps and fails one missing example at a time otherwise — never `docs/` for lint's sake: `docs/**` sits in `vite.config.ts`'s `lint.ignorePatterns`, so `vp run lint` neither lints nor type-checks the site. Derive the set from the verification command's full import graph — plugin/config edges included, never the edited tree alone: the docs build resolves `@hellajs/ssr` through `plugins/astro/server.mjs` and `@hellajs/*` through the registry dist the demo islands import, so its green set is `core css dom resource router ssr ui` (`store` is prose-only in the docs pages — not an import). A package scaffolded after the cut has no `node_modules` at all (the seed's install predates its package.json) — re-run `npm install` once after scaffolding, and keep the resulting `package-lock.json` hunks that record the new package's own workspace entry: that is component delta, never seed drift to restore. Lockfiles are dual: `npm install` refreshes `package-lock.json` only — run `bun install` alongside it so the tracked `bun.lock` follows (the seed writes it with bun's toolchain). Do this before the baseline run.

## Step 2 — Establish a green baseline, then execute per type

Green baseline first — any red afterward is attributable to your change. Baseline red → stop and report; never layer changes on a broken start. DoD items are the primary contract; the type-floor is the safety net for checks a weak DoD omits.

**Load before the first edit of every task** — produce through the row's inputs whether or not the plan's Strategy names them; re-slice per file, never from memory. A file's own extension picks its guide over its task's row (AGENTS.md §Style guides).

Verification commands are fixed by AGENTS.md §Scripts + §Testing — never bare `vp test` (packages test against `dist/`; `vp run coverage` rebuilds it first):

| Type | Load before writing | Baseline | Verification floor after |
|---|---|---|---|
| **Code/Tests** (`packages/*`) | `guides/code.md` (`lib/`), `guides/tests.md` (`tests/`) | `vp run coverage <pkg>` + `vp run lint` | DoD green; `vp run lint` exits 0 — lint red = not done, fix before ticking; guides' structural rules hold on changed files (rules coverage can't see → the matching `audit-*` skill); new/changed exports documented; backward compatible or a migration note exists |
| **Code/Tests** (`plugins/*`) | same | `vp run coverage <plugin>` + `vp run lint` (plugin scope still bundles first — astro tests load `@hellajs/core`'s dist; `guides/tests.md` §Triage & Gate Semantics) | DoD green; same floor |
| **Docs** | `docs-writer` + `guides/docs.md`; that workspace's `*-best-practices` (below) | cross-check examples against current source | examples resolve; `vp run lint` exits 0; no claim contradicts the implementation |
| **Config / agent files** | `guides/code.md` §Config Verification Checklist (config), `guides/scripts.md` (`scripts/**`, `utils/**`), `author` (skills, `AGENTS.md`, `guides/`) | the runnable checks the plan names (`vp run lint`, guards as applicable) | checks pass; referenced scripts still resolve |

**Docs tasks produce through `docs-writer`** — Steps 1-6 on every touched page; `{pkg}-comparison.md` → `comparison`. Each touched doc under `packages/<pkg>/` or `plugins/<p>/` pulls that workspace's `<name>-best-practices` skill into the unit: load it for the examples, then `rg -l '<touched path>' .agents/skills/<name>-best-practices/rules/` — every citing rule still reads true or is edited in the same unit through `rules/*.md` (never the compiled `AGENTS.md`), then `vp run skills-build <name>-best-practices>` and `vp run skills-check` exit 0.

Docs-only changes skip typecheck/coverage — they verify code, not prose — never skip lint: `vp run lint`'s guard suite polices docs (structure, doc-links, em-dash). Exception: site code under `docs/src/` (`.ts`/`.tsx`) has no typecheck gate — lint ignores `docs/**` and `astro check` refuses TypeScript 7 (`@astrojs/check` not installed) — so typecheck a touched set with a scoped probe: a temp tsconfig extending `docs/tsconfig.json` whose `include` is the touched glob, `./node_modules/.bin/tsc -p <file> --noEmit`, its error set diffed against the same probe on HEAD (the demos carry pre-existing errors); delete the temp file. A scoped run failing on files outside the target package is foreign, not yours — `guides/tests.md` §Triage & Gate Semantics.

## Step 3 — Contract-consistency gate, then tick honestly

### Contract-consistency gate (before ticking)

- **Code (Surface: yes)** — implemented signatures match the plan's delta verbatim; every file touched as specified.
- **Tests** — every scenario has a corresponding test, no more, no less.
- **Docs** — every doc update produced the specified content; delta signatures appear verbatim.

Mismatch = unticked box. Fix the implementation to match the contract, or — if the contract is wrong — return to `plan`. Never tick a box that papers over a mismatch.

### Tick honestly

Plan is a file → edit it: rewrite each `[ ]` to `[x]` inline with its evidence note. The edit tool can fail to match byte-present oldText containing `[ ]` sequences or escape-heavy markdown (e.g. `` \` `` escaped-backtick runs) — after one such failure, apply the flips/replacements by index with a python heredoc asserting `count == 1` per replacement; never retry reconstructed strings, and re-verify file state after any reported-partial edit call. Inline plan → record ticks + evidence in the response.

Each tick: `[x]` + a short note citing evidence — command + exit status, or file + symbol anchor cross-checked (never line numbers). Example: `[x] \`vp run coverage core\` exits 0 — verified`. **No note, no tick.** A DoD item phrased as a predicted result is untickable by construction — the trap list is `plan` Phase 3; a DoD violating it goes back to `plan`.

Task header `## [ ] Task` → `## [x] Task` only when every DoD is `[x]` and the consistency gate passed. After ticking, recompute: zero `[ ]` task headers → top marker flips `[x]`.

**Set aggregate (multi-file set):** after completing this file, scan every sibling's top marker; all `[x]` → flip `index.md`'s top marker. Worktree runs never do this — the merge runner recomputes.

## Step 4 — Blast-radius check

Before declaring done: nothing outside touched files regressed — run checks in every module importing a changed symbol; coverage not below baseline; no doc contradicts code; no `<name>-best-practices` rule still states the old behavior (`rg -l '<changed symbol>' .agents/skills/<name>-best-practices/rules/`; edits as in Step 2); no sibling test asserts dead behavior. Coverage below baseline: attribute the drop from the istanbul JSON (`--coverage.reporter=json --coverage.reportsDirectory=<gitignored dir>`, per-statement and per-branch counts of the dist file) — the text table's `Uncovered Line #s` column is not a zero-statement list. A drop the contract's own delta caused — a split, retarget, or setup removal that left an arm without its only coverer — is a coverage gap, not an implementation mismatch: restore the arm with the smallest test that reaches it, in a file no count DoD pins, and disclose it on the coverage tick as a contract deviation.

## Step 5 — Completion pipeline and report

Fires mechanically once the unit's tasks are ticked — no offering. Order fixed: the matching `audit-*` skill → redo → feedback → memory.

- **(a) audit** — run the matching `audit-*` skill on the changed files of every task (Code → `audit-code` — judgment lenses included when Surface:yes — Tests → `audit-tests`, Docs → `audit-docs`, scripts/config → `audit-scripts`; enforcement point for structural rules `vp run coverage` cannot see).
- **(b) Redo pass, ONE.** In-contract findings (changed files, behavior inside the planned delta — rule or judgment) → fix, re-run the gate. Scope-expanding or contract-contradicting → return to `plan`. A needed second pass → stop and report.
- **(c) feedback** — invoke; a clean run no-ops.
- **(d) memory** — events as they fire.
- **(e) Report** — per-task status: done, already-correct, rejected (reason), or structurally-invalid. Plan file → carries every tick + evidence. Confirm: blast radius checked; set aggregate updated; every tick evidence-backed; type-appropriate verification actually ran. Any gap → not done.
- **(f) Delivery (worktree runs)** — the report names the component's slug and hands off to the operator-run merge runner (the single human checkpoint; the merge runner owns the commit). Blast radius ran inside the worktree; main-tree blast radius is the merge runner's.

Run the prime handoff gate; highest-friction skill in the loop — evaluate the `feedback` trigger table literally: verification failure + the fix that worked → `memory`; wrong plan assumption deviated from → `memory`; rework from a symptom-patch → `feedback`; verification command hard to find → `memory`; repeated failure pattern across runs → `feedback`.
