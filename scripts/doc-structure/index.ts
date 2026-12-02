import type { Finding } from "./finding.ts";
import { collectMdxCorpus } from "./corpus.ts";
import { checkFenceParity } from "./check-fence-parity.ts";
import { checkTutorialParity } from "./check-tutorial-parity.ts";
import { checkAnchors } from "./check-anchors.ts";
import { checkWrappers } from "./check-wrappers.ts";
import { checkRegistration } from "./check-registration.ts";
import { checkExampleConventions } from "./check-example-conventions.ts";
import { checkTableParity } from "./check-table-parity.ts";
import { checkObjectLiterals } from "./check-object-literals.ts";

/**
 * Guard (`vp run lint:structure`): eight structural checks over the docs surfaces.
 * Catches the classes of defect that shipped before it existed — an unclosed code
 * fence that mangled every block after it, Complete-Code drift between a tutorial
 * and the app it documents, broken `#`-anchors, pages unreachable from the nav,
 * wrappers carrying content against the zero-content rule, table delimiter rows
 * that disagree with their header and render the table as prose, and doc-example
 * constructs the conventions ban.
 *
 * 1. Fence parity — every `.mdx` under each package's `docs/`, every
 *    `examples/<name>/tutorial.mdx`, and every page under `docs/src/pages/` must
 *    have an even count of top-level fences (lines matching /^```/). An odd count
 *    means one fence never closed and every block after it renders as prose (or
 *    worse, prose renders as code).
 *
 * 2. Tutorial Complete-Code parity — for each `examples/<name>/tutorial.mdx` with
 *    a `## Complete Code` section: every `### \`src/...\`` block must byte-match
 *    the real file (trailing-newline-insensitive), and every real `src/` file must
 *    be documented (ambient shims like `vite-env.d.ts` are exempt). Single-file
 *    apps — no `### \`src/...\`` headings and exactly one src file — fall back to
 *    the section's lone fence, which must byte-match that file.
 *
 * 3. Anchor resolution — every internal site link with a `#` fragment
 *    (`](/path#anchor)` or `href="/path#anchor"`) must resolve against the target
 *    page's heading-derived slug set (GitHub-style slugs, matching Astro's
 *    default). URL→file mapping mirrors `doc-links.ts`: `/<rel-path>` without
 *    extension; `index.mdx` serves its directory URL.
 *
 * 4. Wrapper validity — every site page under `docs/src/pages/` must carry frontmatter
 *    with `title`, `description`, and `layout`. Pages that import a package doc
 *    (the `@core/…`–`@examples/…` site aliases) are import-rendering wrappers: their
 *    body may contain only imports, component tags, and optional
 *    `<hr />` dividers. Site-authored content pages (no package-doc
 *    import — quick-start, testing patterns) are exempt from the zero-content
 *    rule but not from the frontmatter rule.
 *
 * 5. Nav/index registration — every page in the `learn`, `reference`,
 *    `plugins`, `headless`, and `ui` sections (excluding `index.mdx` enumeration
 *    pages) must appear in `docs/src/nav.ts`
 *    (learn labels lowercase to slugs; reference slugs and plugin names verbatim;
 *    headless/ui slugs flat under the section root),
 *    every nav entry must have a page (no dead entries), and every learn content
 *    page must also appear in its enumeration page (`learn/index.mdx` for
 *    concepts/tutorials, `learn/patterns/index.mdx` for patterns).
 *
 * 6. Example conventions — the mechanically detectable code-style rules from
 *    `guides/docs.md`: no `children` prop typed `unknown`, no `<summary>Internal
 *    Mechanics</summary>` details blocks, no `<span>⚠️</span>` / `<span>ℹ️</span>`
 *    alert icon spans, no `> ⚠️` blockquote markers, no function-wrapped
 *    `class`/`style`/`title`/`href`/`id` attributes inside jsx/tsx fences, no
 *    single-line `css()`/`style()` object arguments (multiline always,
 *    single-property calls included), and no dangling styling calls in
 *    `packages/css/docs` — the object argument's opening brace hugs the call
 *    line; real source follows the formatter and Complete-Code tutorial
 *    fences mirror their files. JSX is the only
 *    example syntax; the rule stays audit-enforced.
 *
 * 7. Table delimiter parity — outside code fences, a header row starting with
 *    `|` whose next line is a delimiter row must match its cell count (an
 *    escaped `\|` does not split a cell). GFM refuses the whole table on a
 *    mismatch, rendering it as prose; data-row width deviations render
 *    survivably and stay unchecked.
 *
 * 8. Object-literal break — every object literal, type literal, and interface
 *    body with two or more members in a ts/tsx/js/jsx fence (and an astro
 *    fence's frontmatter) breaks across lines, one member per line.
 *    AST-accurate (`utils/object-literals.ts`: fences are prepared first — a
 *    jsx tag carrying TypeScript, exercise blanks, and statement-level
 *    adjacent JSX all parse; a parse that still fails is a fragment, not a
 *    pass), so destructuring, JSX containers, blocks, and comments never
 *    trip it.
 *    Corpus: the mdx corpus plus root/package/plugin READMEs, comparison
 *    docs, `guides/*.md`, and the site demos under `docs/src/demos/` (`.ts`
 *    and `.tsx`, rendered by the View Code card). Skill fences belong to
 *    `vp run skills-check`.
 *
 * No package scoping; scans every package, example, and site page.
 */

/**
 * Runs the eight structure checks in reporting order: fence parity, tutorial
 * parity, anchors, wrappers, registration, example conventions, table parity,
 * object literals. The mdx corpus is collected once for the checks that take
 * it; the anchor check collects its own (one alias hop from each page).
 * @returns Every finding, and the mdx corpus size the entry reports on success
 */
export function runDocStructureChecks(): { findings: Finding[]; corpusSize: number } {
  const corpus = collectMdxCorpus();
  const findings = [
    ...checkFenceParity(corpus),
    ...checkTutorialParity(),
    ...checkAnchors(),
    ...checkWrappers(),
    ...checkRegistration(),
    ...checkExampleConventions(corpus),
    ...checkTableParity(corpus),
    ...checkObjectLiterals(corpus),
  ];
  return { findings, corpusSize: corpus.length };
}
