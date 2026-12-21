---
name: feedback
description: >
  Review a just-completed run for friction and conservatively apply edits to AGENTS.md, the guides, or a skill (left uncommitted for diff review) so the next run is better. Runs the thread scan first: parses the session transcript for failed/repeated commands, context bloat, and wasted round-trips as ground truth instead of self-recall. Use after a task that hit errors, rework, a wrong assumption, a rule or tool that didn't hold, or a user correction — when explicitly asked how a run went — or at any handoff whose trigger evaluation needs evidence. A clean run proposes nothing; that is the common and correct outcome. Use ONLY for improving the config/skills, not for doing the work itself.
---

# Feedback

The self-improvement loop: AGENTS.md, `guides/`, and `.agents/skills/` govern the work; feedback governs them. Conservative by design — a clean run is a good run. Compound value is high (one rule fix improves every future run), but the bar is cited evidence from THIS run, never imagination. Evidence is ground truth: the thread scan parses the session transcript (every command, result, and token), never self-recall alone. Governed by prime.

## Step 1 — Scan the thread, then evaluate the trigger table

Ground truth before recall — run the thread scan (skip only when the handoff gate just produced the report):

    node .agents/skills/feedback/scripts/scan.ts "$PI_SESSION_FILE"  # this thread's session
    node .agents/skills/feedback/scripts/scan.ts --all               # every session + cross-run recurrence

Both derive the session dir from cwd: from a component worktree, `$PI_SESSION_FILE` (harness-exported) pins this thread's file, and `--all` (which ignores a positional) runs from the main tree. `--all` prints one report per session (tens of thousands of lines), takes no tail flag, and ends with the `### Cross-run recurrence` block: redirect it to a gitignored `.cache/` log and read from that heading on. No session file resolves → say so and evaluate from run awareness alone. Classify every scan hit before judging rows:

- **Preventable** — a missing or vague instruction caused it (name guessed wrong, output re-derived, an unshaped dump) → maps to a trigger row; propose.
- **Noise** — typo, environment, one-off exploration miss. Recorded; no proposal.
- **Rule violated** — an always-loaded economy rule (global config §Shell & tool economy / §Discovery) already forbids it. One-off → no proposal. Recurring across runs (`--all`) → the rule is not holding; propose sharpening or relocating it.

Feedback fires iff ANY row held this run:

| # | Trigger | Read as |
|---|---|---|
| 1 | A check, gate, or command failed ≥2 attempts | A rule or tool didn't hold — the prescription was wrong for reality |
| 2 | A stated rule, guide, or skill text conflicted with observed source/behavior | Config drift or a wrong rule |
| 3 | The user corrected or redirected mid-run | The config steered wrong |
| 4 | A tool behaved contrary to its documented contract | Doc rot in the config |
| 5 | Output was re-derived, redone, or guessed-then-corrected | An instruction was missing/vague |
| 6 | Redundancy found: a line duplicating always-loaded context or another file | Context tax |
| 7 | Scan hit classified preventable or recurring: failed command, duplicate invocation, over-read, unbatched round-trip, truncation-marked dump | An economy rule was missing, vague, or not holding |

Zero rows → "clean run, no proposals", stop. Do not rationalize a row into existence; do not wave one away — evaluate the table literally.

**Scan both scopes before closing** — project (this repo) vs global (generalizes across projects). The first finding noticed anchors attention; re-scan the other scope.

## Step 2 — Propose, conservatively

One proposal per fired trigger:

> **Target**: `AGENTS.md §[section]` | `guides/[file].md §[section]` | `.agents/skills/[skill]/SKILL.md §[step]`
> **Evidence**: the trigger row + the scan line or the specific run moment
> **Gap**: what the config didn't cover or got wrong
> **Proposal**: the specific edit, with reasoning

No bundling unrelated issues; no hypothetical improvements without run evidence. A proposal touching a guide syncs the checklist item that audits the rule in the same pass — the matching `audit-*` skill ticks the checklist, not the prose.

**Root agent-file drift routes here.** Divergence in root-level agent files — root `AGENTS.md`, `guides/`, `.agents/skills/` (dangling skill tokens, stale `§` citations, prose the source has outgrown) — is feedback territory, not a code change: surface it as a Step 2 proposal targeting the drifted file. Package AGENTS.md drift belongs to `audit-docs`, `scripts/AGENTS.md` drift to `audit-scripts`.

## Step 3 — Route each proposal

**Kind:**
- **Config/skill gap** (instruction missing/vague/wrong) → edit root `AGENTS.md`, `guides/`, or `.agents/skills/` (first-party files).
- **Project rule conflicted with the work** → rule update for that rule (guide, guard, or AGENTS.md), not a config edit. User-directed work pre-accepts its rule update: derive it and apply uncommitted via Step 4 (`author`); agent-initiated conflicts surface as proposals for the user (AGENTS.md §Non-negotiables).
- **Recallable fact/decision, not a rule** → hand to `memory`.

**Scope:** project → this repo's config; global → the user's global agent config (outside this repo). Test: *would this fix apply in any project?* Don't bury a universal lesson in one project; don't pollute project config with generic rules.

## Step 4 — Apply, uncommitted

Apply immediately — no approval round-trip. `author` applies AGENTS.md/guides/SKILL.md edits (voice, anatomy, cross-reference sync same-pass). Report each edit: file + section + evidence + reasoning. Everything lands **uncommitted** — the never-commit rule is the checkpoint: reviewed as `git diff`, rejected by reverting. A merits rejection is dropped; re-propose only on new evidence.

## Self-check

Scan ran (or its absence stated); every scan hit classified (preventable / noise / rule-violated); trigger table evaluated literally (each row checked, not vibes); both scopes scanned; every proposal cites its trigger row + the scan line or run moment; clean run → said so; applied via `author`, uncommitted.
