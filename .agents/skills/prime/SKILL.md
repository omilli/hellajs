---
name: prime
description: >
  The operating backbone — load FIRST on any non-trivial task, before doing the work. Carries the skill loop (idea/audit-*/feature -> plan -> worker, with feedback/memory firing cross-cutting), the handoff gate, the repo memory protocol, and the layering contract that keeps skills free of duplicated rule text. Load before any substantive work; skip for trivial lookups.
---

# Prime

Method, scope discipline, discovery, and tool economy live in the always-loaded agent config; the HellaJS rules (guides, gates, blast radius) live in root AGENTS.md. This skill carries only the skill system: the loop, the handoff gate, the memory protocol, and the contract every other skill is written under.

## Layering contract

Skills carry workflow logic — loop steps, gates, evidence rules — and name HellaJS artifacts by pointer: `vp run coverage <pkg>` (AGENTS.md §Scripts), `guides/tests.md`, `memory/`, `plans/…`. They never restate an always-loaded rule. A section duplicating always-loaded context is deleted, not maintained; a rule genuinely absent everywhere routes through `feedback`, not into the skill.

## The loop

    idea / audit-* / feature  (entry: decide WHAT)
        -> plan      (structure HOW: a task-contract)
        -> worker    (execute it, ticking each DoD with evidence)
            on a plan-gap -> back to plan
            on a design fork -> back to idea
            on completion (Code/Tests) -> the matching audit-* skill -> redo (in-contract) -> feedback -> memory

    Cross-cutting, firing from ANY skill at completion:
        friction -> feedback  (apply config/skill edits)
        durable fact/decision -> memory

**Transition table** (lookup; prose above is the why):

| From | Trigger | To |
|---|---|---|
| entry (idea / audit-* / feature) | findings to act on | `plan` |
| `plan` | contract approved | `worker` |
| `worker` | plan-gap (contract incomplete) | `plan` |
| `worker` | design fork (contract wrong deeper down) | `idea` |
| `worker` | plan unit ticked | the matching `audit-*` skill by unit type, mechanically |
| `worker` | in-contract audit finding | redo pass (self, one) |
| `worker` | worktree run delivered for merge (user-invoked) | `merge` |
| any skill | friction that should change always-on text | `feedback` |
| any skill | recallable verified fact/decision | `memory` |
| any skill | clean run | nothing |

## Handoff gate

After any substantive work (skill used, files edited, commands run, decision made), scan both tracks and invoke the matching skill yourself — do not wait for the user. Root AGENTS.md §Response protocol carries the summary table; this section is the authoritative protocol.

- **Downstream** — the next skill if work continues (entry → `plan`; `plan` → `worker`; `worker` → `plan` on a gap, `idea` on a fork). One sentence + justification, or "nothing downstream."
- **Self-improvement** — run the `feedback` thread scan (`node .agents/skills/feedback/scripts/scan.ts "$PI_SESSION_FILE"`, that skill's Step 1), then evaluate its trigger table: any trigger fired → `feedback`, reusing the fresh report. A recallable verified fact/decision → `memory`.

Worker completions fire the completion pipeline (matching audit-* skill → redo → feedback → memory) without offering; every other handoff invokes the target skill rather than offering it. Clean run → skip self-improvement; trivial change → skip everything. Mandatory — silently skipping the gate equals skipping a verification step.

**Where the loop lands here:** plan contracts are files under `plans/<package>/<category>/<topic>/`; a DoD gate is a §Scripts command (`vp run coverage <pkg>` / `<plugin>`; plugin-suite scope semantics — `guides/tests.md` §Triage & Gate Semantics); evidence cites file + symbol anchors, never line numbers; a Break-severity finding needs an empirical repro (§Skills).

## Memory

`memory/` records verified decisions and confirmed facts so prior learning is recallable instead of re-derived. The KB is a flat dir of self-contained `memory/*.md` entries (write side: the `memory` skill).

- **Read the KB first on every task.** Before opening any target source/test/doc: `rg -i -l '<term>' memory/` with the target's distinctive tokens (symbol names, message literals, error codes) over bare package names, which match a large share of the KB. Re-search when the run first enters a measurement sub-domain (coverage attribution, a JSON reporter) before its first attempt, with artifact tokens (`istanbul`, `coverage-final`, `jq`) rather than the field's noun (`coverage` matches a large share of the KB and drops the wanted entry past the cap): the up-front search covers the unit's subject, and the KB files measurement tooling by tool name. Open a full entry only when it is load-bearing for this task; judge that from the `title:` line first, not by opening bodies: `rg -i -l '<term>' memory/ | xargs rg -m1 '^title:' | head -40` prints the candidate titles in one call, capped so a broad term cannot dump the KB. Run `node .agents/skills/memory/memory.ts stale`; re-verify anything listed before trusting it.
- **rg the KB on failure or a suspiciously clean result, not just up front.** A failed check, a retry, or a probe/scanner/sweep reporting zero over a corpus: `rg -i -l` the distinctive tokens (`happydom location`, `uncovered closing brace`, `sweep`, `probe`, `results:0`, the tool's name) before forming a hypothesis or declaring done — the trigger vocabulary is failure-shaped and zero-shaped for exactly this moment, and a scanner that swallows errors reads as clean.
- **Write on a memory event** — the `memory` skill's Step 1 list. Boundary vs `feedback`: feedback changes a rule (always-on text); memory records a recallable fact/decision that changes no rule.
- **Cite an entry by its stem** (`NNN-slug`, the file name) in plans, tick notes, and reports — never a bare `NNN`: IDs renumber and refuted entries are deleted, so a bare ID points the next reader at nothing (2026-12-20: 4 of the 10 IDs cited across `plans/` resolved to no entry); a stem keeps its topic words searchable in the KB and the git log.
