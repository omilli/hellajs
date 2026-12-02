# Package Docs Style Guide

Uniform conventions for all package documentation. Package docs live in `packages/{name}/docs/` and are imported by the website in `docs/src/pages/`.

## Contents

Decision index — jump to the section for the decision you are making. This guide is long; do not scan linearly. The barrel that defines which exports are documented is `lib/index.ts` (see `code.md` §Canonical paths).

| Decision | Section |
|---|---|
| Which of the 6 doc templates? | §Template Selection |
| Which file path? | §File Locations & Naming |
| Extending an existing doc (adding an option/field/method)? | §Extending Existing Content |
| Function vs Prefix doc structure? | §Function & Prefix Docs |
| Multi-method export (`resource`, `resourceCache`, `store`)? | §Multi-Method Exports |
| Which section does new content go in? | §Content Scope → What Goes Where |
| Content depth or internals disclosure? | §Content Strategy → Internals Budget |
| Page opener, title length, sentence and paragraph length, jargon, emphasis, mechanism, result comments? | §Content Strategy → Prose Rules |
| Tone for a doc type? | §Content Strategy → Tone by Doc Type |
| Signature format in `## API`? | §API Section |
| Overloaded function? | §API Section → Overloaded Functions |
| Callable namespace member (`ssr.async`)? | §API Section → Callable Namespaces |
| Language tag for a code block? | §Code Examples → Language Tags |
| Import style? | §Code Examples → Import Style |
| Example code style (attribute values, prop types, children type, object/type literal break, css layout, `style()` label form)? | §Code Examples → Example Code Style |
| API name in prose: backtick, link, or plain? | §Cross-References → API Names in Prose |
| Cross-reference link format? | §Cross-References → Link Format |
| Frontmatter rules? | §File Locations & Naming → Frontmatter |
| Length ranges per doc type? | §Length Targets |
| Em/en dash usage? | §Typography |
| Section heading naming (word cap, banned generics and scaffolds)? | §Section Headings |
| Tutorial progressive-build? | §Tutorial Docs |
| Website wrapper page? | §Website Wrapper Pages |
| Site-only / cross-package page? | §Website Wrapper Pages → Site-Authored Content Pages |

Sections in order: File Locations & Naming · Decision Precedence · **Content Strategy** · Template Selection · Function & Prefix Docs · Concept Docs · Pattern Docs · Index Docs · Tutorial Docs · Website Wrapper Pages · **Extending Existing Content** · Content Scope · API Section · Code Examples · Example Syntax (JSX Default) · Cross-References · Tables · Alert Boxes · Typography · Section Headings · Length Targets · Verification Checklist.

## File Locations & Naming

| Type | Path | Naming |
|------|------|--------|
| API reference | `packages/{name}/docs/api/{export}.mdx` | Match export name exactly, lowercase (`signal.mdx`, `on.mdx`, `foreach.mdx`, `cssvars.mdx`) |
| Concept | `packages/{name}/docs/concepts/{topic}.mdx` | Lowercase, hyphenated (`error-handling.mdx`, `reactive-refs.mdx`, `lazy-loading.mdx`) |
| Pattern | `packages/{name}/docs/patterns/{topic}.mdx` | Lowercase topic (`reactivity.mdx`, `routing.mdx`, `styling.mdx`) |
| Package index | `packages/{name}/docs/index.mdx` | Always `index.mdx` |
| Website wrapper | `docs/src/pages/{section}/{package}/{name}.mdx` | Matches package doc |
| Tutorial | `examples/{name}/tutorial.mdx` | Lowercase app name, always `tutorial.mdx` |

### Frontmatter

- **Package docs** (`packages/*/docs/**/*.mdx`) and **tutorial content docs** (`examples/*/tutorial.mdx`): No frontmatter.
- **Website wrapper pages** (`docs/src/pages/**/*.mdx`): Always include `title`, `description`, `layout`:

```yaml
---
title: signal
description: A reactive primitive that holds a value...
layout: ../../../layouts/MainLayout.astro
---
```

## Decision Precedence

When rules conflict, resolve in this order:

1. **Accuracy** — examples and claims match actual behavior
2. **Reader clarity** — a developer new to HellaJS understands the doc without seeing the codebase (§Content Strategy)
3. **Consistency** — follow the template structure and conventions
4. **Brevity** — the shortest complete telling; the examples-first method (§Content Strategy) is the default route to all four

## Content Strategy

Docs serve a developer new to HellaJS reading top-down to accomplish a task. Every doc answers, in order: what is this for, how do I use it, what should I watch out for. The reader has not seen the codebase and never needs to.

### Task-First Framing

Open with the job the reader gets done, not the library's design. The one-line description states the outcome ("Animate elements in and out of the DOM with CSS classes"), never the internal shape ("returns a function with `isDynamic: true`" — that is implementation, and it lives in `## API` at most). One or two sentences, no feature list, no selling, no mechanism claim, no comparison to another library (`lead-page-opener`).

### Examples First

Per topic: one or two lead sentences stating the behavior in plain words, the runnable example with each result in a trailing comment, then only what the code cannot show (constraints, ordering, failure modes). Where a claim can be demonstrated, demonstrate it; prose never restates a result a comment shows (`shape-lead-example-gaps`, `code-comments-carry-output`).

### Internals Budget

Internal mechanism appears only when it changes what the reader does. Test each candidate fact: does knowing this change how the reader writes code, calls the API, or debugs a failure?

- **Passes**: state the observable behavior plus the required action; the mechanism gets at most one clause.
- **Fails**: cut it. Marker comments, reconciliation maps, module-level clocks, algorithm names, and design rationale ("a component layer would rebuild machinery HellaJS already has") never appear.

A mechanism the reader must act on is a contract, not an internal: document it as behavior ("call the dispose handle in the same path that closes the UI; several behaviors listen on `document`, and a skipped dispose leaks a live listener"). A section whose title is a mechanism claim (`## Static Markup Is Cheap`) goes with its content (`sent-behavior-not-mechanism`).

### Plain Language

Write for a developer who knows JavaScript and nothing about HellaJS: define package vocabulary on first use or replace it with everyday words; never two undefined terms in a sentence. One idea per sentence, two clauses and 30 prose words at most; 1-3 sentences per paragraph. Present tense, direct voice, no hedging. No bold or italics in prose (`sent-short-sentences`, `sent-plain-words`, `sent-no-emphasis`).

### Progressive Depth

Simplest to advanced within every doc: the opening example is the smallest complete use case; edge cases and advanced compositions follow the basics, never open the doc (`shape-smallest-first`).

### Prose Rules

The reference page is `packages/core/docs/concepts/reactivity.mdx`: every page is written to its shape. The rules live in `.agents/skills/docs-writer/rules/` (one file per rule; the Incorrect passage quoted from a current doc, the Correct passage in the reference page's shape, the exemplifying reference section cited; `_template.md` is the authoring contract). The index (rule → one-liner, by category: `lead` openings, `shape` section and example shape, `sent` sentences, `code` comments) is the `docs-writer` SKILL.md §Content rules; bare rule names in this guide are `rules/<name>.md`.

Measurement: a prose probe counts paragraphs over three sentences (`P3`), sentences over thirty prose words (`S30`), headings over five words (`H5`) or scaffolded (`HBAN`), headings whose next content is a list, fence, table or sub-heading outside the template-fixed sections (`HJUMP`), emphasis in prose outside the sanctioned labels (`EM`), internals vocabulary (`VOC`, a candidate list for disposition), and backticked API names linked more than once per page (`LINK2`). The reference page reads zero on every counter; the overhaul plan set under `plans/all/docs/plain-language-overhaul/` carries the probe. `audit-docs` ticks the Prose block of §Verification Checklist against these rules; the probe counters are its mechanical floor.

### Tone by Doc Type

| Doc type | Tone |
|---|---|
| API docs | Direct and factual. Describe behavior, not intentions: "Signals create reactive links", not "You can use signals to...". "Returns a class name", not "Will return...". |
| Concept docs | Explanatory and educational; analogies allowed. Present tense, no hedging. Cross-reference API docs on first mention of each export. |
| Pattern docs | Terse. One sentence per pattern, then the code. |
| Tutorials | Conversational ("Let's build...", "Now add..."). Imperative for instructions; Code Explanation bullets stay factual. |

## Template Selection

1. **Function Doc** — Export has a function/object signature (`signal`, `mount`, `css`, `router`, `store`, `ForEach`, `$ref`)
2. **Prefix Doc** — Prefix-based feature with no function signature (`on:`, `e:`, `hook:`, `error:`)
3. **Concept Doc** — Explanatory content (`templates`, `error-handling`, `lifecycle-hooks`)
4. **Pattern Doc** — Copy-paste snippets (`reactivity`, `routing`, `styling`)
5. **Tutorial Doc** — Progressive-build walkthrough (`counter`, `todo`, `blog`)
6. **Index Doc** — Package landing page

## Function & Prefix Docs

Function docs use this structure. **Prefix docs are identical except**: use `## Usage` instead of `## Basic Usage`, and omit `## API`.

```
# {exportName}

One-line description of what the export does.

## Basic Usage / ## Usage                 ← "Basic Usage" for functions, "Usage" for prefixes

Self-contained, runnable example with imports.

## API                                    ← Function docs only

TypeScript signature with parameter descriptions.

## Key Concepts (optional but common)

### {Concept Name}

Sub-sections explaining behavior, patterns, or features.

## Important Considerations (optional)

### {Gotcha Name}

Pitfalls, anti-patterns, and edge cases.
```

### Section Rules

- **`# Title`**: Always present. Matches the export name exactly (`# signal`, `# ForEach`, `# $ref`, `# on:`). Never skip. Exception: headless api docs consumed by a headless-section wrapper page omit the H1 — the wrapper page's `<h1>` is the page's only top-level heading (§Website Wrapper Pages → Rules).
- **One-line description**: Always present immediately after the title. One sentence stating the reader's outcome (§Content Strategy → Task-First Framing). Be consistent within a package (period for definition-style, no period for tagline-style).
- **`## Basic Usage` / `## Usage`**: Always present, always first after the description — the reader runs code before reading types (§Content Strategy → Examples First). Self-contained, runnable, with imports. Exception: headless api docs consumed by a headless-section wrapper page omit the section — the wrapper page's live demo plus its View Code card (the sliced, copy-paste-complete demo export) carries the runnable example, and the doc opens at its description followed by `## API`.
- **`## API`** (function docs only): Always present, directly after `## Basic Usage`. TypeScript signature with parameter descriptions. Method `###` sub-headings (Multi-Method Exports pattern) are reserved for exported methods only — never interleave usage/examples/concepts between method sub-headings; those belong under `## Key Concepts` as a `###`.
- **`## Key Concepts`**: Present when there are multiple behaviors/features to explain. `###` sub-headings for each. Any non-standard content lives here as a `###`.
- **`## Important Considerations`**: For gotchas/anti-patterns/non-obvious behaviors. `###` sub-headings for each.

**Order migration**: docs written before the example-first order (`## API` preceding `## Basic Usage`) are pending a batched migration; new and revised docs use the order above. `audit-docs` reports legacy order as one sweep finding, not a per-doc blocker.

## Concept Docs

For conceptual content in `packages/{name}/docs/concepts/`.

```
# {Concept Name}

One-line description of the concept.

## {Section Name}

Explanation with code examples.

### {Sub-topic}

Detailed explanation.

... repeat sections ...
```

### Rules

- **`# Title`**: Always present. Capitalized concept name (`# Routing`, `# State`, `# Styling`). Exception: ui component concept docs consumed by a ui-section wrapper page omit the H1 — the wrapper page's `<h1>` is the page's only top-level heading and the doc opens at `## API`.
- **`##` sections**: Free-form, organized by topic. Use descriptive section names.
- **Section order**: simplest to advanced (§Content Strategy → Progressive Depth); the first example is the smallest complete use case.
- **Internals**: pass the §Content Strategy → Internals Budget test; concept docs explain behavior and contracts, never machinery or design rationale.
- **Hella terms only**: ui component concept docs describe behavior in hella terms; upstream-catalog references (shadcn, Radix, "the ref") do not appear in component docs — catalog provenance lives in `packages/ui/README.md` and `ui-comparison.md`.
- **Code examples**: Self-contained with imports on first example per page.
- **Cross-references**: Link to API docs on first mention of each export.

## Pattern Docs

For copy-paste snippets in `packages/{name}/docs/patterns/`.

```
# {Topic}

Short intro sentence.

### {Pattern Name}

One-line description of the pattern.

Code block with imports.

### {Pattern Name}

One-line description.

Code block with imports.

... repeat patterns ...
```

### Rules

- **`# Title`**: Always present. Capitalized topic name (`# Reactivity`, `# Routing`, `# Styling`).
- **No `## Basic Usage` or `## API`**: Patterns use `###` headings directly.
- **Self-contained**: Every code block includes imports. Patterns must be copy-pasteable.
- **One pattern per `###`**: Each pattern is independent and solves a specific task.
- **Cross-references**: Link to API docs on first mention of each export.

## Index Docs

Each package has an `index.mdx` landing page.

```
## {PackageName}

One-sentence description of the package.

### Installation

```bash
npm install @hellajs/{name}
```

### Example

Self-contained example demonstrating core functionality (15–40 lines, with imports).

### API

- **[export](/reference/{package}/{export})**: Description
- **[export](/reference/{package}/{export})**: Description

### Concepts

- **[Concept](/learn/concepts/{name})**: Description

### Patterns

- **[Pattern](/learn/patterns/{name})**: Description
```

### Rules

- **`## Title`**: Uses `##` (not `#`) because the page is embedded in a larger layout. No `#` heading.
- **No frontmatter.**
- **Installation**: Always present. Just the npm install command.
- **Example**: Self-contained, 15–40 lines, demonstrating the primary use case with imports.
- **API / Concepts / Patterns**: Bullet lists with bold backtick-wrapped names linking to reference docs. The bold-link format (`**[name](/reference/...)**`) follows this template and does **not** require backticks — the backtick-wrapping rule applies to inline prose references only. Link on first mention only.

## Tutorial Docs

Tutorials follow a strict progressive-build pattern: each section adds code on top of the previous, building toward the complete app shown at the end. The tutorial doc AND the working app both live in `examples/{name}/` — `tutorial.mdx` sits next to the code it documents. The website page is a thin wrapper (§Website Wrapper Pages).

### Template

```astro
# Build a {Name} App

Brief intro paragraph.

Jump to the [Complete Code](#complete-code) for the finished application.

## What You'll Learn

- **[Concept](/reference/path)**:  Description
- **[Concept](/reference/path)**:  Description

We'll start simple and add complexity step by step, so you see how each concept builds on the previous ones.

## Project Setup

### Installation

npm create vite + npm install commands.

### Configuration

vite.config and tsconfig blocks.

## {Concept Section}

Intro sentence connecting to previous section.

Code block with context markers.

**Code Explanation**

- **`api`**:  Description
- **`api`**:  Description

... repeat concept sections ...

## Next Steps

- **[Link](/path)**:  Description
- **[Link](/path)**:  Description

Closing sentence.

## Complete Code

Full runnable code matching the example app.
```

### Rules

- **Frontmatter**: none — the wrapper page owns `title`, `description`, `layout`. **Language tag**: `tsx` (TS tutorials) / `jsx` (JS).
- **Progressive build**: each section adds code on top of the previous; never removes or rewrites earlier code. **Context markers** (`//... add after X`, `//... rest unchanged`) show placement — never full file repeats; the reader builds up from previous sections.
- **Exercise blanks**: `/**/` marks a reader-filled blank (`const filter = /**/;`), legal alongside `//...` markers. `vp run doc-snippets` skips blocks containing `/**/` (answers vary); every non-blank line must still be valid for the language tag, and the answer must appear in a later section or Complete Code.
- **Code Explanation**: always after every code block — bullet list, bold backtick-wrapped API names linking to reference docs on first mention, factual tone.
- **Callouts**: `<Callout variant="error">` (import from `@components/Callout.astro`) for critical warnings (mutation pitfalls, reactivity gotchas), followed by Good/Bad examples.
- **Dev server callout**: in the section where the app first becomes reachable, the actual run command + URL — Vite: `npm run dev` + `http://localhost:5173`; Node-served SSR: the start command (`npm run dev` / `node --watch src/server.js`) + its URL.
- **What You'll Learn**: bold concept labels + brief descriptions, linked to reference docs on first mention. **Project Setup**: always `### Installation` (npm commands) + `### Configuration` (vite config, tsconfig, and the entry `index.html` with its mount-point element and module script — scaffold templates ship no `#app` div, and `mount` throws on a missing target).
- **Next Steps**: 3 links + one-line closing sentence. **Complete Code**: every source file under `examples/{name}/src/` appears identically (ambient shims like `vite-env.d.ts` may be omitted); single-file apps one block, multi-file one `### `src/...`` heading + block per file; configs appear in Project Setup.

### Concept Section Order

Arrange sections so each introduces one or two new concepts. Typical order: 1. **State** (signal/store) + mount → 2. **Styles** (css, style, vars) → 3. **Derived values** (computed) → 4. **Controls/View** (event handlers, ForEach, bind directives) → 5. **Effects** (effect, localStorage) — optional, last, only when persistence/side effects are part of the app. Adjust to the app's build-up; State always first; Styles and controls may merge for simple apps.

## Website Wrapper Pages

`docs/src/pages/` pages are thin wrappers that import and render package docs and example tutorials. **Zero content of their own** — except the sanctioned site-authored kind below.

### Format

```mdx
---
title: {name}
description: One-line description matching the package doc.
layout: ../../../layouts/MainLayout.astro
---

import ContentName from '@{package}/{type}/{name}.mdx'

<ContentName />
```

### Import Aliases

| Alias | Resolves to |
|-------|-------------|
| `@core/` | `packages/core/docs/` |
| `@dom/` | `packages/dom/docs/` |
| `@css/` | `packages/css/docs/` |
| `@headless/` | `packages/headless/docs/` |
| `@primitives/` | `packages/primitives/docs/` |
| `@resource/` | `packages/resource/docs/` |
| `@router/` | `packages/router/docs/` |
| `@store/` | `packages/store/docs/` |
| `@ssr/` | `packages/ssr/docs/` |
| `@ui/` | `packages/ui/docs/` |
| `@examples/` | `examples/` |

### Rules

- **Reference wrapper** (`docs/src/pages/reference/{package}/{name}.mdx`): imports `@{package}/api/{name}.mdx`. **Concept wrapper** (`learn/concepts/{name}.mdx`): `@{package}/concepts/{name}.mdx`. **Pattern wrapper** (`learn/patterns/{name}.mdx`): `@{package}/patterns/{name}.mdx`. **Headless-section page** (`docs/src/pages/headless/{name}.astro`): a self-contained `.astro` page owning the page's `<h1>` — frontmatter imports `MainLayout`, `DemoFrame`, the `{Name}Demo` island export from `../../demos/headless/`, and `@headless/api/{name}.mdx` (whose content omits its own H1 and `## Basic Usage` section); the body renders, in order, `<h1>{name}</h1>`, `<DemoFrame code="{Name}Demo">` wrapping the one `client:load` demo island plus its `CodeExample` View Code card (the sliced, copy-paste-complete demo export — factory usage and inline `style()` — with the shared copy button), and the package-doc content tag; `title`/`description` carry verbatim from the replaced `.mdx` wrapper's frontmatter. Pages sit flat at `/headless/<slug>` — the sidebar's Components/Utils groups are pure `nav.ts` headings sorted A-Z, not page folders. Migration note: config pages (`index`, `installation`, `theming`) keep the `.mdx` wrapper shape, and API pages not yet converted keep it too. **UI-section page** (`docs/src/pages/ui/{name}.astro`): a self-contained `.astro` page — frontmatter imports `MainLayout`, `InstallSection`, `Demo`, and `@ui/concepts/{name}.mdx`; the body renders, in order, `<h1>{Name}</h1>` plus a one-sentence `<p>` description (the component's lead line, no upstream-catalog references), the hero demo frame (`<div class="demo-frame dark" id="demo"></div>`), `<InstallSection entry="{name}" />` (site-generated Installation tabs), the package-doc content tag, an `Examples` h2, and `<Demo>` cards (titled demo frames with collapsible View Code); one page-level `<script>` composes the vendored components through the `<${Component}>` embedded-tag syntax and `mount`s into the hero frame and every Demo card's frame id — the frames, InstallSection/Demo tags, and script are sanctioned structural content alongside the package-doc component tag, not prose. Each demo demonstrates one distinct behavior the package doc documents, none twice; 2-4 live demos per page (hero + 1-3 cards). Wire page scripts and Demo `code` to hella's event contract: native-element events use the `on:` prefix (`e:` for direct handlers); a plain `on*` attribute is a reactive prop, invoked once at mount and never on the event. Component props use the registry's declared names (`ariaLabel`, not `aria-label`): vendored parts forward declared props only.
- **Component name**: PascalCase from the file name (`signal.mdx` → `SignalContent`). **No content** between the import and the component tag.
- A wrapper MAY import and render multiple package docs, separated by `<hr />`, when the site joins related content under one URL — concepts from different packages, or sibling exports within one package — each import still follows the alias + PascalCase rules, and the wrapper still carries zero prose.

### Site-Authored Content Pages

Content spanning packages or site-only (quick-start, testing patterns) may live as a **site-authored content page** under `docs/src/pages/`: full body content, complete frontmatter, no package-doc import. The zero-content rule applies only to import-rendering wrappers. Registration duties unchanged — `nav.ts` + enumeration index. `vp run lint:structure` check 4 detects the kind by the absent package-doc import and exempts it from the zero-content rule, never from the frontmatter rule.

## Extending Existing Content

Most real doc work extends an existing doc; it does not create a new one. Traverse this when adding an option, field, method, or section to an existing `.mdx`. Derived from §Multi-Method Exports, §Content Scope, §API Section.

```
Extending an existing doc?
├─ New option on a multi-method export's interface (e.g. invalidates on ResourceOptions)
│   ├─ Add the field to the interface block (verbatim signature + one-line description)
│   └─ Earn a ### under ## Key Concepts when the behavior warrants explanation
│       └─ Else leave it inline in the interface block with its description
├─ New method on a multi-method export
│   └─ Add a ### sub-heading under ## API per §Multi-Method Exports (never interleave usage between methods)
├─ New standalone export (re-exported by lib/index.ts)
│   └─ New file docs/api/{export}.mdx (Function doc) + new website wrapper page
├─ New gotcha / pitfall on an existing export
│   └─ ### under ## Important Considerations
├─ New behavior spanning multiple exports
│   └─ New file docs/concepts/{topic}.mdx (Concept doc); cross-reference from each API doc
└─ Copy-paste recipe for a pattern
    └─ New ### in docs/patterns/{topic}.mdx, or new patterns file if the topic is new
```

Never duplicate (§Splitting & Duplicate Rules): if two docs would cover the same content, show a brief summary in one and cross-reference the other.

## Content Scope

### What Goes Where

| Content | Location |
|---------|----------|
| Function signature + params | `api/{name}.mdx` → `## API` |
| Basic usage example | `api/{name}.mdx` → `## Basic Usage`; headless api docs instead carry it as the headless-section page's demo + View Code card (§Function & Prefix Docs → Section Rules) |
| Behavior explanation (1–2 paragraphs) | `api/{name}.mdx` → `## Key Concepts` |
| Multi-topic conceptual guide | `concepts/{name}.mdx` |
| Gotchas/anti-patterns | `api/{name}.mdx` → `## Important Considerations` |
| Copy-paste code snippets | `patterns/{name}.mdx` |
| Step-by-step app build | `examples/{name}/tutorial.mdx` |

### Splitting & Duplicate Rules

- Only document exports from `index.ts`. Testing utilities and internal state accessors exported from `internal/` paths are **not** documented.
- When an API doc crosses its §Length Targets flag line, evaluate whether `## Key Concepts` sections should move to a `concepts/` doc. Leave a brief summary in the API doc with a cross-reference.
- **Cross-reference rather than duplicate.** If two docs cover the same topic, show a brief summary with a cross-reference. The `mount` doc should not re-document lifecycle hooks — reference the `hook:` prefix doc instead:

```markdown
Elements support lifecycle hooks via the [`hook:`](/reference/dom/hook) prefix. See [`hook:`](/reference/dom/hook) for all available hooks.
```

## API Section

### Format

```typescript
function exportName<T>(paramName: ParamType): ReturnType
```

Followed by a bullet list of parameters:

- `paramName`: Terse one-line description.
- **Returns**: Description of the return value.

### Rules

- Use `typescript` language tag for the signature block.
- **Returns**: uses bold + colon as a separate bullet.
- Generic parameters shown in the signature (`<T>`); list separately only if they have constraints.
- Complex types (interfaces, unions) may be inline or in separate blocks below the signature.
- **Interface blocks stay comment-free on member lines**: `vp run doc-snippets` skips signature-only blocks, but its detector reads trailing comments as executable code, so a commented interface block gets typechecked while the `import type` lines that would satisfy it (living in a skipped signature block) are discarded. Keep interface-member lines bare; put behavior in prose or tables.
- **Type accuracy**: interface/type signatures match the actual exported types from `index.ts`, including wrapper/view types. If the runtime type is a wrapper interface (a read-only view over an internal collection), document the wrapper by name — never substitute a familiar built-in (`Map`) implying capabilities it lacks. Code examples only call methods the documented interface exposes.

### Overloaded Functions

Show each overload as a separate block with an inline comment describing when to use it. **Do not collapse overloads into a single union signature.**

```typescript
// With an initial value
function signal<T>(initialValue: T): {
  (): T;
  (value: T): void;
};

// Without an initial value
function signal<T>(): {
  (): T | undefined;
  (value: T | undefined): void;
};
```

### Callable Namespaces

Members of a callable namespace (`ssr.async`, `ssr.stream`) must be shown as valid TypeScript — a typed namespace-object signature block or a real call site. Never pseudo-syntax like `ssr.async(node: HellaNode): Promise<string>`: it parses as neither a declaration nor an expression, so a reader cannot paste it into a `.ts` file.

```typescript
// ✅ Signature — typed namespace-object declaration
declare namespace ssr {
  function async(node: HellaNode): Promise<string>;
}

// ✅ Call site — a real expression
const body = await ssr.async(<p>Hello {() => user(1)}</p>);
```

```typescript
// ❌ Pseudo-syntax — not valid TypeScript
ssr.async(node: HellaNode): Promise<string>
```

Document each member as its own `###` under `## API` (Multi-Method Exports pattern) with the signature block above plus a self-contained example.

### Multi-Method Exports

For exports exposing multiple methods (`resource`, `resourceCache`, `store`), document each method as a `###` sub-heading under `## API` with its own description and code example. Group methods by category when the list is long:

```
## API

[Signature block with all overloads and interfaces]

### Read Methods

### `get`

Description of the method.

```typescript
// Self-contained example
```

### `map`

Description.

### Write Methods

### `set`

Description.
```

### Complex API Exception

For exports with very large API surfaces (25+ options), inline TypeScript interfaces with JSDoc-style comments are acceptable instead of the bullet-list format. Use only when bullet-list would be impractical due to volume.

## Code Examples

### Language Tags

- **Pure API code** (no JSX, no TypeScript annotations beyond parameters): `typescript`
- **JSX code blocks**: `jsx`
- **Plain JavaScript** (no type annotations, no JSX: config files, small call snippets): `js`
- **CSS with JSX**: `jsx`
- **TypeScript features with JSX** (a type assertion, a non-null `!`, a generic call): `tsx`; a `typescript` fence parses JSX as type assertions (TS1161)
- **Config files**: file type (`js` for vite.config.js, `json` for tsconfig.json, `bash` for shell commands)

### Import Style

Every code block must show relevant imports at the top:

```typescript
import { signal, computed } from '@hellajs/core';
```

- Use package imports (`@scope/package-name`), never relative paths. Registry components (`@hellajs/ui` docs) are the exception: the copied file is app-local source with no package surface, so usage imports it from the project's components dir (`import { Input } from './components/input';`).
- Only show imports needed for the example — not every dependency.
- First example in a doc must show the import for the export being documented. Subsequent examples in the same doc may omit if they're the same.
- Prefix docs (`on:`, `e:`, etc.) must also show imports in their first example.

### Example Code Style

Seven rules for how example code is written:

- **Attribute values written directly**: `class={active() ? "on" : "off"}`, never function-wrapped (verified: `plugins/compiler/src/utils/reactive.mjs` `maybeReactive` auto-wraps call-containing expressions and passes top-level functions through — JSX examples never need it).
- **Zero-arg bindings bare**: `checked={enabled}`, `on:click={toggle}`, `data-state="${state}"` — never `checked={() => enabled()}`. Every runtime path calls function values with zero args, so the wrapper is a dead closure. A wrapper earns its tokens only by doing work — consuming a parameter (`oninput={(v) => url(v)}`), preserving a receiver (`() => obj.method()`), or composing (`class=${() => "btn " + variant()}`); mixed-string attribute values substitute statically and keep call syntax (`class="btn ${variant()}"` — the concat stringifies a bare function).
- **Extracted prop types**: component examples extract multi-prop inline prop types to a named `type` declared above the component; never inline `{ a, children }: { a: string; children?: HellaChildren }`.
- **`children` typed `HellaChildren`**: imported from `@hellajs/dom`, never a catch-all placeholder (the pre-convention examples lied about the contract).
- **Object literals and type literals with two or more members always break across lines**: one member per line, at every nesting depth, on every code-bearing surface — package docs, tutorials, comparison docs, READMEs, plugin READMEs, site demos, skill rules, and this guide. Options bags (`combobox({ items, value, onValueChange })`), array data rows (`[{ value, label }]` — one object per array line, one property per object line), spread-plus-key updates (`{ ...todo, completed: !todo.completed }`), and inline signature types (`options: { readonly: R; equals?: StoreEquals<T> }`) all break. Object lines end with a comma; type-literal lines (`type X = { … }`, inline annotations, interface bodies) end with a semicolon. A `// { … }` result comment showing an output shape is a comment, not a literal; it stays compact. `vp run lint:structure` (check 8) and `vp run skills-check` enforce the break mechanically. oxfmt does not: it keeps a short literal inline, though it preserves a literal once its first member sits on its own line — the shape real source (tests, example `src/`) keeps under the formatter, and Complete-Code tutorial fences mirror their files byte-for-byte.
- **Styling object literals hug their call** (`packages/css/docs`): the full break above plus single-property objects, with the opening brace on the call's line for a sole argument (`style({`), on the preceding argument's line otherwise (`style('card', {`, `vars(tokens, {`), consecutive object arguments joined `}, {`, and the closing `}` beside the `)` (`});`). `vp run lint:structure` enforces hug and full break for `packages/css/docs` fences; other packages' multi-argument calls may take the formatter's one-argument-per-line shape.
- **`style()` labels go positional**: `style('card', { … })` and `removeStyle('card', obj)`, never the options-object label (`style({ … }, { label: 'card' })`, `style(obj, { label: 'card' })`). The object form appears only where the `label` option itself is taught (`packages/css/docs/api/style.mdx` Basic Usage and API list) and in array-form merges (`style([a, b], { label })` has no positional overload; `concepts/styling.mdx` states it). Applies to every code-bearing surface: package docs, tutorials, site demos (`docs/src/demos/*-demo.tsx`, rendered by the View Code card), comparison docs, plugin READMEs, and `*-best-practices` rule files. Audit-enforced — no guard detects the object form.

```tsx
// ❌ Function-wrapped attribute, inline multi-prop type, single-line css, options-object label
function Badge({ label }: { label: string }) {
  const badge = css({ color: "crimson" });
  const card = style({ padding: "1rem" }, { label: "card" });
  return <span class={() => "badge"}>{label}</span>;
}
```

```tsx
// ✅ Direct attribute value, extracted prop type, HellaChildren, multiline css, positional label
import { css, style } from '@hellajs/css';
import type { HellaChildren } from '@hellajs/dom';

type BadgeProps = {
  label: string;
  children?: HellaChildren;
};

function Badge({ label, children }: BadgeProps) {
  const badge = css({
    color: "crimson",
  });
  const card = style('card', {
    padding: "1rem",
  });
  return <span class="badge">{label}{children}</span>;
}
```

### Good/Bad Patterns

- `❌` for bad patterns (with comment explaining why)
- `✅` for good patterns (with comment explaining why)
- `⚠️` for warnings/important notes (use sparingly)

```typescript
// ❌ Direct mutation - no updates triggered
todos()[0].text = 'Learn Signals';

// ✅ Create new reference to trigger updates
todos(todos().map(todo => 
  todo.id === 1 ? {
    ...todo,
    text: 'Learn Signals',
  } : todo
));
```

### Variable Names

Descriptive names for signals, computed values, and effects. No single-letter names (`a`, `b`, `c`, `x`, `y`, `z`) — they obscure meaning.

```typescript
// ❌ Single-letter names - meaningless
import { signal } from '@hellajs/core';
const a = signal(1);
const b = signal(2);
const c = computed(() => a() * b());

// ✅ Descriptive names - self-documenting
import { signal, computed } from '@hellajs/core';
const count = signal(1);
const multiplier = signal(2);
const doubled = computed(() => count() * multiplier());
```

Well-known math names (`x` for coordinate, `i` for index, `fn` for function parameter) are acceptable in context.

### Comment Style & No Test Assertions

- Comments explain **why**, not what. Terse and conversational.
- Inline comments for output expectations: `// Logs: "The count is: 5"`
- **Confirm output comments by running the block**: effect re-runs are batched (a log appears only after `flush()` or at the end of the synchronous code), so a `// Logs:` comment on a write line is false when a later line runs first. Call `flush()` after the write when the next line must show the result. `vp run doc-snippets` only typechecks: execute plain `ts`/`js` blocks under `node` against the built `dist/` (a scratch `.mts` under gitignored `.cache/`, browser globals stubbed), and pin JSX blocks in a test.
- **Never** use test-framework assertions (`expect`, `toBe`, `toThrow`, `describe`, `it`, `test`) in documentation. Use comments and `console.log` output instead.

```typescript
// ❌ Test assertion
expect(() => badComputed()).toThrow('fail');

// ✅ Comment with try/catch
try {
  badComputed(); // Throws: Error 'fail'
} catch {}
```

### Implementation Accuracy

- Examples must reflect actual behavior; simplifications that omit error handling/edge cases carry a comment noting what is simplified.
- **Static vs reactive**: `css()` and `style()` throw on function values — reactive leaves belong to `vars()`. Resolve conditions before the call; for style values that track signals, author tokens with `vars()` and consume its `var()` references.
- **No silent no-ops**: every example does what its comments claim. Demos of `get`/`read`/`data()` read keys written earlier in the same block (or a clearly-marked setup block) — a silent `undefined` return contradicts the prose and teaches the wrong contract. Methods whose effect depends on prior state (cache TTL, ongoing requests, configuration) seed that state explicitly.
- **Callback parameter types**: examples treat parameters as the type the implementation passes. A hook typed `(err: unknown) => void` passing the raw error → examples must not access `.category`/`.code` without a type guard; a callback the implementation never invokes for a condition (error handler skipped for aborts) → examples must not show it firing. Document categorized/wrapped variants separately from raw callbacks.

### Code Block Length

5–30 lines. If >30, simplify. If the concept genuinely requires more, use context markers (`//...`) to omit irrelevant parts.

### Exports per Doc

One block per doc carries `export` lines. `vp run doc-snippets` concatenates a doc's same-language blocks into ONE module, and export-bearing blocks (any line matching `/^(declare|export) /m`) hoist whole to module scope, so a second one collides: TS2451 on shared export names, TS2528 on double `default`. Every other block is nested inside the previous block's scope, so a later block referencing an earlier block's name still typechecks and a repeated name shadows instead of colliding: the tool cannot enforce self-contained blocks, keep each one self-contained for the reader. Structure multi-page or multi-component examples as one export-bearing block plus self-contained export-free blocks; narrate additional pages in prose or build-output comments.

## Example Syntax (JSX Default)

JSX is the only example syntax in every package, `dom` included. Write every example as JSX. There is no second syntax and no build-free-recipe exception.

## Cross-References

### API Names in Prose

Every API name in prose is exactly one of three forms. Audit-policed: English-word collisions (`route`, `store`, `effect`, `signal`) make the split non-mechanical, so `vp run doc-links` sees only the linked form.

| The mention names... | Form | Example |
|---|---|---|
| a code identifier: an export, method, property, option, param, type, CSS class, or literal, linked or not | backticked | `` `pending` is `true` ``; `` `flush()` throws to its caller `` |
| an export at its first mention in the doc | backticked + linked | `` A [`signal`](/reference/core/signal) holds a value `` |
| a concept: the English word for the thing the API produces | plain | a signal holds a value; route handlers; a store keeps one identity |

- **Identifier vs concept**: the symbol the reader types is an identifier (backticks); the value or idea the reader gets is a concept (plain). `route()` is an identifier; "the current route" is a concept. When one word is both, the article test decides: "a signal" / "signals" is the concept; `signal` / `signal()` is the callable.
- **Backticks are unconditional for identifiers**: a mention after the linked first is backticked without a link. A bare `flush` in prose is a defect.
- **Link the first mention per doc, never again**: a doc never links to its own page as a cross-reference. In-page `#anchor` navigation (a `## API` intro pointing at its own `###` members) is not a cross-reference and is exempt.

### Link Format

```markdown
[`name`](/reference/{package}/{name})
```

- Display name is the bare export name, no call parens: [`flush`](/reference/core/flush), never [`flush()`](/reference/core/flush). `vp run doc-links` skips `name()` display names as non-identifiers, so they ship unchecked; `flush()` belongs in prose, where the parens show a call.
- Concept pages and subpath modules link in plain text, never backticked: a backticked display name must be a barrel export of the target package, or `vp run doc-links` fails it.
- Always use full path format — never relative links.
- Section headings should not contain links.
- No `## Related` section — use inline cross-references in text.
- **Index bullets**: The bold-link format in index docs (`**[name](/reference/...)**`) follows the Index Docs template and does not require backticks. The backtick-wrapping rule applies to inline prose references only.

```
[signal](/reference/core/signal)  → WRONG
[`signal`](/reference/core/signal) → CORRECT
[`flush()`](/reference/core/flush) → WRONG (call parens; the guard skips it unchecked)
[templates](/learn/concepts/templates) → CORRECT (concept, not a function)
```

### URL Scheme

| Target | Path pattern |
|--------|-------------|
| API reference | `/reference/{package}/{export}` |
| Concepts | `/learn/concepts/{topic}` |
| Patterns | `/learn/patterns/{topic}` |
| Tutorials | `/learn/tutorials/{name}` |

## Tables

Use for structured data: error categories/status enums, hook timing reference, option lists with types and descriptions, timeline comparisons.

```markdown
| Time | State | Behavior |
|------|-------|----------|
| 0-30s | Fresh | Returns cached data instantly |
| 30s+ | Stale | Returns cached data + background fetch |
```

- Tables supplement text explanations — don't use them as a replacement.
- Always include header row.
- Keep columns narrow enough for readable rendering.
- Delimiter row cell count must match the header row (escaped `\|` does not split a cell); GFM refuses the whole table otherwise. Enforced by `vp run lint:structure`.
- **Prop tables (`Prop | Type | Default`)**: the Default column holds actual default values only. End-user slot rows (`children`, children-passing `content`/`trigger` props) have no default and show `-`; a slot's role or behavior lives in the prose around the table, never in the Default cell.

## Callouts

Use the site Callout component for callouts needing visual emphasis. Import it at the top of the file; the `@components/*` alias resolves into the docs site:

```mdx
import Callout from "@components/Callout.astro";

<Callout variant="info">Content here</Callout>
```

- Use sparingly — most information belongs in normal text.
- Prefer `variant="info"` for informational notes. Avoid `variant="warning"`.
- Use `<Callout variant="error">` for critical warnings in tutorials. The component renders `role="alert"` itself; do not wrap callout content in extra divs or spans.

### Blockquote Callouts

For single-sentence callouts needing more emphasis than plain prose but less than a full callout, use a blockquote with a bold label:

> **Performance**: snapshot accesses every signal in the store.

At most one per section. Prefer inline `⚠️` for in-code warnings; Callout components for multi-sentence or critical warnings.

## Typography

Em dashes (`—`, `&mdash;`, `&#8212;`, `&#x2014;`, `&#8213;`) and en dashes (`–`, `&ndash;`, `&#x2013;`) are **banned** in every user-facing file: root and site READMEs, `packages/{pkg}/docs/**/*.mdx`, package `README.md` / `CHANGELOG.md` / `{pkg}-comparison.md`, `plugins/{p}/README.md`, `examples/*/tutorial.mdx`, `docs/src/pages/**/*.mdx`, and `.changeset/*.md`. The ban covers prose, tables, frontmatter descriptions, and comments inside code blocks (fences are no exemption: tutorial code comments are user-visible). ASCII `-` stays legal everywhere (`--` CSS custom properties, `---` rules, hyphenated names).

Rewrite per occurrence, never a mechanical `" - "`:

- Definitional appositive (`X — Y` where Y defines X): colon, `X: Y`.
- Linked clauses: semicolon, or two sentences where emphasis deserves it.
- Aside or supplement: parentheses, or a comma when light. Paired dashes (`X — Y — Z`): parentheses or commas.
- Table cell (`Yes — detail`): `Yes: detail`.
- Code comment (`… — detail`): `…; detail` or `. detail` (fits §Code Examples → Comment Style & No Test Assertions).
- Numeric range: ASCII hyphen (`5-30`), never an en dash.

Rewrites must not change meaning, link targets, identifiers, or fenced code semantics. Where a sentence reads worse after rewrite, restructure the sentence instead of forcing a colon. Enforcement: `vp run em-dash`, composed into `vp run lint:guards` (CI). Agent-facing files (AGENTS.md, guides, memory, plans) are exempt.

## Section Headings

Headings at every level (`#`, `##`, `###`, `####`) name their specific topic in five words or fewer: a noun phrase (`## How Effects Run`), an imperative (`### Replace, Don't Mutate`), or the thing explained (`### Custom Equality`). Generic labels — `Overview`, `Summary`, `Comparison`, `Implementation`, `Lifecycle`, `Details`, `Basics`, `How it works` — communicate nothing to a reader scanning the table of contents and are **banned**. Scaffolds that describe a section's role instead of its subject — `Mental Model`, `The Shape of a Template`, `Understanding X`, `Working with X` — are banned for the same reason. Mechanism claims (`## Static Markup Is Cheap`, `## Only What You Use Ships`) sell how the library works and name no reader task: cut them with their content (§Content Strategy → Internals Budget). Template-fixed headings (`## Basic Usage`, `## API`, `## Key Concepts`, `## Important Considerations`) are never reworded. Name the subject directly or cut the content (`lead-section-titles`).

Name the subject directly: `### JSX vs Raw AST` instead of `### Comparison`; `### Connection, Disconnection, and Reconnection` instead of `### Lifecycle`.

## Length Targets

| Doc type | Healthy range | Flag beyond |
|----------|---------------|-------------|
| API docs | 100–450 lines | 600 lines |
| Concept docs | 40–500 lines | 800 lines |
| Prefix docs | 50–300 lines | 450 lines |
| Pattern docs | 100–450 lines | 600 lines |
| Index docs | 40–100 lines | 150 lines |
| Code blocks | 5–40 lines | 100 lines |

Within the healthy range, length is not a review topic. Between the range and the flag line, length is judgment: trim repeated prose, split only genuinely independent sub-topics. Beyond the flag line, trim or split. Flag lines are calibrated above every current doc, so the audit raises length only for way-beyond outliers.

## Verification Checklist

Run this when holding a Docs file (`.mdx` / `.md`). Each item is a yes/no or a cross-check. This is the audit floor stated where the rules live; `audit-docs` reads it instead of reconstructing it from prose. Docs-only input skips `vp run coverage` — it verifies code, not prose.

**Location & template**
- [ ] File at the right path per §File Locations & Naming; filename matches export name (API) or is lowercase-hyphenated (concepts/patterns)
- [ ] Correct template from §Template Selection (Function / Prefix / Concept / Pattern / Index / Tutorial); ui component concept docs hosted by a ui-section wrapper omit the H1 and open at `## API` (§Concept Docs → Rules); headless api docs hosted by a headless-section page omit the H1 and `## Basic Usage` section (§Function & Prefix Docs → Section Rules)
- [ ] Every new/extended section follows §Extending Existing Content

**Frontmatter**
- [ ] Package docs (`packages/*/docs/**/*.mdx`) have no frontmatter
- [ ] Website wrappers (`docs/src/pages/**/*.mdx`) carry `title`, `description`, `layout`
- [ ] UI-section pages (`docs/src/pages/ui/*.astro`) follow the page contract: `<h1>` + one-sentence `<p>` lead (no upstream-catalog references), hero demo frame, `<InstallSection>` tag, package-doc tag, `Examples` h2, `<Demo>` cards, and one inline `<script>` mounting every frame, wired with `on:`-prefixed native-element events and registry-declared prop names (§Rules)
- [ ] Headless-section pages (`docs/src/pages/headless/*.astro`) follow the page contract: `<h1>` + `<DemoFrame>` wrapping the one `client:load` demo island + package-doc content tag, title/description carried verbatim from the replaced `.mdx` wrapper (§Website Wrapper Pages → Rules)
- [ ] Site-authored content pages (no package-doc import) carry complete frontmatter and are registered in `nav.ts` + their enumeration index

**Structure (Function & Prefix docs)**
- [ ] `# Title` matches the export name exactly (`# signal`, `# ForEach`, `# on:`); headless api docs consumed by a headless-section wrapper page omit the H1 (§Section Rules)
- [ ] One-line description immediately after the title; states the reader's outcome, not the internal shape (§Content Strategy → Task-First Framing)
- [ ] `## Basic Usage` (functions) / `## Usage` (prefixes) present and first; `## API` (Function docs only) directly after it — new and revised docs use the example-first order, legacy signature-first docs are pending batched migration; headless api docs consumed by a headless-section page omit the section — the page's demo + View Code card carries the example (§Section Rules)
- [ ] Multi-method exports use `###` sub-headings under `## API`; no usage interleaved between methods
- [ ] Callable-namespace members shown as valid TypeScript — typed namespace-object block or call site, never pseudo-syntax (§API Section → Callable Namespaces)
- [ ] Interface blocks carry no trailing member comments (doc-snippets signature-only detector; type imports from skipped signature blocks are discarded)

**Content strategy**
- [ ] Every topic: runnable example before its explanation; prose carries only what code cannot show (§Content Strategy → Examples First)
- [ ] Internals pass the budget test — observable behavior plus required action, mechanism at most one clause; no marker comments, module-level clocks, algorithm names, or design rationale (§Content Strategy → Internals Budget)
- [ ] Content ordered simplest to advanced; the opening example is the smallest complete use case (§Content Strategy → Progressive Depth)

**Prose (reference shape; rules under `.agents/skills/docs-writer/rules/`, §Content Strategy → Prose Rules)**
- [ ] Opener: one or two sentences stating what the reader does and gets; no feature list, selling, mechanism, or comparison (`lead-page-opener`)
- [ ] Every heading names its topic in five words or fewer; no scaffold or mechanism-claim titles (`lead-section-titles`)
- [ ] Every `##`/`###` outside the template-fixed sections runs lead, example, gaps: one or two lead sentences, the example, then only what the code cannot show; no list-first, no heading-into-fence (`shape-lead-example-gaps`)
- [ ] First example per page and per section is the smallest complete use case (`shape-smallest-first`)
- [ ] One idea per sentence (two clauses, 30 prose words); 1-3 sentences per paragraph (`sent-short-sentences`)
- [ ] Every library word defined on first use or replaced with everyday words; never two undefined terms in a sentence (`sent-plain-words`)
- [ ] No bold or italics in prose outside the sanctioned labels (`**Returns**`, index/tutorial link bullets, Code Explanation bullet labels, blockquote labels) (`sent-no-emphasis`)
- [ ] Behavior plus required action only; no mechanism, allocation/hashing/tree-shaking prose, or design rationale (`sent-behavior-not-mechanism`)
- [ ] Every result the prose relies on sits in a trailing comment on the line that produces it; comments state results, not what the line is (`code-comments-carry-output`)

**Code examples**
- [ ] `typescript` for annotated API code; `js` for plain JavaScript; `jsx` for JSX; `tsx` for TypeScript features with JSX; correct tag per §Language Tags
- [ ] JSX is the only example syntax in every fenced block (§Example Syntax (JSX Default)); audit-enforced, deliberately outside `vp run lint:structure` — example syntax is judgment
- [ ] No upstream-catalog references (shadcn, Radix, "the ref") in component docs — provenance lives in `packages/ui/README.md` and `ui-comparison.md` (§Concept Docs → Rules)
- [ ] Attribute values written directly, never function-wrapped — `vp run lint:structure` bans function-wrapped `class`/`style`/`title`/`href`/`id` inside jsx/tsx fences (§Code Examples → Example Code Style)
- [ ] Zero-arg fn/signal bindings bare (`{fn}`, `="${fn}"`) — never `{() => fn()}`; wrappers only when they consume a param, preserve a receiver, or compose; mixed-string attribute values keep call syntax (§Code Examples → Example Code Style)
- [ ] Multi-prop component prop types extracted to a named `type` declared above the component; audit-policed — inline multi-prop types are not mechanically detectable, so `vp run lint:structure` skips them (§Code Examples → Example Code Style)
- [ ] No `unknown` annotation on any `children` prop — always `HellaChildren` from `@hellajs/dom`; enforced by `vp run lint:structure` (`children??: unknown` banned) (§Code Examples → Example Code Style)
- [ ] Object literals and type literals with two or more members broken one member per line on every code-bearing surface (docs, tutorials, READMEs, comparison docs, site demos, skill rules), trailing comma on object lines and semicolon on type lines; `// { … }` result comments stay compact — `vp run lint:structure` (check 8) over docs and `vp run skills-check` over skills enforce it (§Code Examples → Example Code Style)
- [ ] Styling object literals hug the call (`style({`, `style('card', {`, `}, {` join) with the closing `}` beside the `)`, single-property objects and options objects included; hug + full break enforced for `packages/css/docs` by `vp run lint:structure`, real source follows the formatter (sole-arg hug, multi-arg one-per-line, tutorial Complete-Code fences mirror their files) (§Code Examples → Example Code Style)
- [ ] `style()` labels positional (`style('card', { … })`, `removeStyle('card', obj)`) on every code-bearing surface — package docs, tutorials, site demos, comparison docs, plugin READMEs, `*-best-practices` rules; the options-object `label` appears only where the option is taught (`api/style.mdx`) and in array-form merges, which have no positional overload — audit-enforced, no guard (§Code Examples → Example Code Style)
- [ ] Imports shown (package imports `@hellajs/...`, never relative); first example imports the documented export
- [ ] No test-framework assertions (`expect` / `toBe` / `describe` / `it` / `test`) — use comments and `console.log`
- [ ] No single-letter variable names (well-known `i`, `x`, `fn` excepted)
- [ ] No silent no-op — every `get`/`read`/`data()` demo reads a key that was written earlier in the block
- [ ] Blocks 5–30 lines; `//…` context markers for longer
- [ ] One export-bearing fenced block per doc (`export` lines hoist to module scope in doc-snippets' concatenated module; a second collides) (§Code Examples → Exports per Doc)

**Tutorials**
- [ ] Dev-server callout: run command + served URL in the section where the app first becomes reachable (Vite `npm run dev` → `http://localhost:5173`; Node-served SSR → start command + its URL)
- [ ] Exercise blanks are `/**/` only, remaining lines valid for the language tag, answers appear in a later section or Complete Code (doc-snippets skips `/**/` blocks)

**Accuracy**
- [ ] Every code example compiles against current source signatures (cross-check `lib/index.ts`)
- [ ] Prop-table Default cells hold actual default values only; end-user slot rows (`children`, children-passing `content`/`trigger`) show `-`, with the slot's role or behavior in the surrounding prose (§Tables)
- [ ] Interface signatures match the actual exported types verbatim (wrapper types named, never substituted)
- [ ] No claim contradicts the implementation — cross-checked against source and tests
- [ ] Every result comment (`// Logs:`, `// 0`, `// Nothing logged`) in a new or rewritten block was confirmed by executing it; a write line's `// Logs:` is true only after `flush()` or at the end of the code (§Code Examples → Comment Style & No Test Assertions)
- [ ] Callback parameter types match what the implementation passes

**Cross-references & tone**
- [ ] Every identifier mention backticked, linked or not (exports, methods, properties, options, params, types, CSS classes, literals); concept nouns plain (§Cross-References → API Names in Prose; audit-policed)
- [ ] Link display names are bare exports without call parens; concepts and subpath modules in plain text (backticked names must be barrel exports; enforced by `vp run doc-links`)
- [ ] Full path format `/reference/{package}/{export}`; link on first mention only, later mentions backticked unlinked (in-page `#anchor` nav exempt)
- [ ] No `## Related` section; cross-references inline
- [ ] Present tense, no hedging; tone matches doc type (§Content Strategy → Tone by Doc Type)

**Typography**
- [ ] No em/en dashes or their HTML entities in any user-facing file (prose, tables, frontmatter descriptions, code-block comments); numeric ranges use ASCII hyphens; enforced by `vp run em-dash` (composed into `vp run lint:guards`)

**Length**
- [ ] Within the healthy range per §Length Targets, or beyond a flag line with trim/split action taken; the range-to-flag zone is judgment, not a finding
