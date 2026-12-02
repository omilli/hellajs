import fs from "node:fs";
import path from "node:path";
import {
  OBJECT_LITERAL_LANGS,
  findUnbrokenLiterals,
  findUnbrokenLiteralsInBlocks,
  logger,
  packagesDir,
  pluginsDir,
  projectRoot,
} from "./utils/index.ts";
import type { UnbrokenLiteral } from "./utils/index.ts";
import { extractBlocks } from "./snippets/blocks.ts";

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

interface Finding {
  file: string;
  message: string;
}

const docsPagesDir = path.join(projectRoot, "docs", "src", "pages");
const demosDir = path.join(projectRoot, "docs", "src", "demos");
const guidesDir = path.join(projectRoot, "guides");
const examplesDir = path.join(projectRoot, "examples");
const navFile = path.join(projectRoot, "docs", "src", "nav.ts");

const FENCE_RE = /^```/;
const COMPLETE_CODE_RE = /^## Complete Code/m;
const SRC_HEADING_RE = /^### `src\/(.+)`$/;
const SITE_LINK_RE = /\]\((\/[^)\s]+#([^)\s]+))\)/g;
const SITE_HREF_RE = /href="(\/[^"\s]+#([^"\s]+))"/g;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;
const SECTION_END_RE = /^## /;
const IMPORT_RE = /^import\s.+/;
const TAG_RE = /^<[A-Za-z][\w.]*\s[^>]*\/?>$|^<[A-Za-z][\w.]*>.*<\/[A-Za-z][\w.]*>$/;
const PACKAGE_DOC_IMPORT_RE =
  /^import\s.+from\s+["']@(core|css|dom|headless|resource|router|store|ssr|ui|examples)\/([^"']+)["']/;

const CHILDREN_UNKNOWN_RE = /children\??:\s*unknown/;
const INTERNAL_MECHANICS_RE = /<summary>Internal Mechanics<\/summary>/;
const ALERT_ICON_SPAN_RE = /<span>(⚠️|ℹ️)<\/span>/;
const BLOCKQUOTE_WARN_RE = /^> ⚠️/;
const JSX_FENCE_RE = /^```(jsx|tsx)\b/;
const CODE_FENCE_RE = /^```(?:typescript|javascript|ts|tsx|js|jsx)\b/;
const WRAPPED_ATTR_RE = /(class|style|title|href|id)=\{\(\) =>/;
const INLINE_CSS_OBJECT_RE = /(css|style)\(\{[^}\n]*\}\)/;
const DANGLING_STYLING_CALL_RE =
  /\b(?:css|style|cva|vars|keyframes|removeCss|removeStyle|removeVars|removeKeyframes)\(\s*$/;
const LONE_OBJECT_OPENER_RE = /^\s*\{,?\s*$/;
const TABLE_DELIM_RE = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/;

/** Mask line-comment interiors (outside quotes) so detectors read code only. */
function maskLineComment(line: string): string {
  const chars = line.split("");
  let quote: string | null = null;
  let i = 0;
  while (i < chars.length) {
    const c = chars[i]!;
    if (quote) {
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c;
    } else if (c === "/" && chars[i + 1] === "/") {
      while (i < chars.length && chars[i] !== "\n") {
        chars[i] = " ";
        i++;
      }
      continue;
    }
    i++;
  }
  return chars.join("");
}

function splitTopLevel(s: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (quote) {
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c;
    } else if (c === "{" || c === "(" || c === "[") depth++;
    else if (c === "}" || c === ")" || c === "]") depth--;
    else if (c === sep && depth === 0) {
      parts.push(s.slice(start, i));
      start = i + 1;
    }
    i++;
  }
  parts.push(s.slice(start));
  return parts;
}

const OBJ_MEMBER_RE = /^\s*(?:'[^']*'|"[^"]*"|[\w$]+)\s*:/;
const OBJ_OPT_MEMBER_RE = /^\s*(?:'[^']*'|"[^"]*"|[\w$]+)\s*\?\s*:/;
const TYPE_VALUE_GUARD_RE =
  /^\s*(?:string|number|boolean|void|any|unknown|never|symbol|object|bigint|null|undefined)\b/;

/** Object-literal shape: colon members with value-looking members; type literals
 * (optional keys, bare type-keyword values, `;` separators) and shorthand-only
 * destructuring are not object literals. */
function isObjectLiteralLike(inner: string): boolean {
  if (inner.includes(";") && !inner.includes(",")) return false;
  let hasColon = false;
  for (const member of splitTopLevel(inner, ",")) {
    const m = member.trim();
    if (!m) continue;
    if (m.startsWith("...")) return true;
    if (OBJ_OPT_MEMBER_RE.test(m)) return false;
    const km = OBJ_MEMBER_RE.exec(m);
    if (!km) continue;
    hasColon = true;
    if (TYPE_VALUE_GUARD_RE.test(m.slice(km[0].length))) return false;
  }
  return hasColon;
}

/** Any brace group opening and closing on this line with object-literal shape. */
function hasSingleLineObject(code: string): boolean {
  const stack: number[] = [];
  let quote: string | null = null;
  for (let i = 0; i < code.length; i++) {
    const c = code[i]!;
    if (quote) {
      if (c === "\\") {
        i++;
        continue;
      }
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c;
    } else if (c === "{") {
      stack.push(i);
    } else if (c === "}" && stack.length) {
      const open = stack.pop()!;
      if (isObjectLiteralLike(code.slice(open + 1, i))) return true;
    }
  }
  return false;
}

/**
 * Counts the cells in a table row: trims, strips one leading and one trailing
 * `|`, then splits on unescaped pipes (an escaped `\|` is cell content, not a
 * divider).
 * @param row The raw table row line
 * @returns The number of cells the row declares
 */
function countCells(row: string): number {
  let inner = row.trim();
  if (inner.startsWith("|")) inner = inner.slice(1);
  if (inner.endsWith("|")) inner = inner.slice(0, -1);
  return inner.split(/(?<!\\)\|/).length;
}

/** Alias prefix → the directory it resolves to under the repo root. */
const ALIAS_DIRS: Record<string, string> = {
  core: "packages/core/docs",
  css: "packages/css/docs",
  dom: "packages/dom/docs",
  headless: "packages/headless/docs",
  resource: "packages/resource/docs",
  router: "packages/router/docs",
  store: "packages/store/docs",
  ssr: "packages/ssr/docs",
  ui: "packages/ui/docs",
  examples: "examples",
};

/**
 * Reads a file as UTF-8, returning `null` if unreadable. Keeps `main` to a single
 * top-level try/catch — per-file read failures are absorbed here.
 * @param filePath Absolute path to the file
 * @returns The file contents, or `null` if unreadable
 */
function readFileOrNull(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf-8");
  } catch {
    return null;
  }
}

/**
 * Recursively collects files under a directory, skipping `node_modules` and
 * `dist`. Same walker `doc-links.ts` uses.
 * @param dir The directory to walk
 * @param exts Only collect files with one of these extensions
 * @returns Array of absolute file paths
 */
function collectFiles(dir: string, exts: string[]): string[] {
  const results: string[] = [];

  function walk(current: string): void {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name === "node_modules" || entry.name === "dist") continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile() && exts.includes(path.extname(entry.name))) {
        results.push(fullPath);
      }
    }
  }

  walk(dir);
  return results;
}

/**
 * Collects every `.mdx` the fence-parity check covers: package docs, example
 * tutorials, and site pages.
 * @returns Array of absolute file paths
 */
function collectMdxCorpus(): string[] {
  const files: string[] = [];
  for (const pkg of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!pkg.isDirectory()) continue;
    files.push(...collectFiles(path.join(packagesDir, pkg.name, "docs"), [".mdx"]));
  }
  for (const example of fs.readdirSync(examplesDir, { withFileTypes: true })) {
    if (!example.isDirectory()) continue;
    const tutorial = path.join(examplesDir, example.name, "tutorial.mdx");
    if (fs.existsSync(tutorial)) files.push(tutorial);
  }
  files.push(...collectFiles(docsPagesDir, [".mdx"]));
  return files;
}

/**
 * Derives the GitHub-style slug for a heading — lowercase, spaces to hyphens,
 * punctuation dropped — matching Astro's default `github-slugger` anchors.
 * @param heading The heading text (no leading `#`s)
 * @returns The anchor slug
 */
function headingSlug(heading: string): string {
  return heading
    .toLowerCase()
    .trim()
    .replace(/[^\w -]/g, "")
    .replace(/ /g, "-");
}

/**
 * Extracts the lines of one fenced block from mdx content.
 * @param lines The mdx lines
 * @param openIdx Index of the opening fence line
 * @returns The block's content lines, or null if the fence never closes
 */
function fenceBody(lines: string[], openIdx: number): string[] | null {
  for (let i = openIdx + 1; i < lines.length; i++) {
    if (FENCE_RE.test(lines[i]!)) return lines.slice(openIdx + 1, i);
  }
  return null;
}

/**
 * Slices a tutorial's `## Complete Code` section — from the heading line down to
 * the next `## ` heading (or EOF).
 * @param lines The mdx lines
 * @returns The section's lines, heading excluded
 */
function completeCodeSection(lines: string[]): string[] {
  const start = lines.findIndex((l) => COMPLETE_CODE_RE.test(l));
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (SECTION_END_RE.test(lines[i]!)) {
      end = i;
      break;
    }
  }
  return lines.slice(start + 1, end);
}

/**
 * Strips a Complete-Code block's optional leading `// src/...` breadcrumb line.
 * @param body The block's content lines
 * @returns The lines without the breadcrumb
 */
function stripBreadcrumb(body: string[]): string[] {
  return body.length > 0 && body[0]!.startsWith("// src/") ? body.slice(1) : body;
}

/**
 * Rstrip-compares a Complete-Code block against the real file (trailing
 * whitespace and the file's final newline are insignificant).
 * @param block The block's content lines (breadcrumb already stripped)
 * @param file Absolute path to the real source file
 * @returns True when the block byte-matches the file
 */
function blockMatchesFile(block: string[], file: string): boolean {
  const real = readFileOrNull(file)!
    .replace(/\n$/, "")
    .split("\n")
    .map((l) => l.replace(/\s+$/, ""));
  return JSON.stringify(block.map((l) => l.replace(/\s+$/, ""))) === JSON.stringify(real);
}

/**
 * Check 1 — fence parity: every mdx has an even top-level fence count.
 * @param corpus Every mdx file in scope
 * @returns Findings (one per file with an odd count)
 */
function checkFenceParity(corpus: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of corpus) {
    const content = readFileOrNull(file);
    if (content === null) continue;
    const count = content.split("\n").filter((l) => FENCE_RE.test(l)).length;
    if (count % 2 !== 0) {
      findings.push({ file, message: `odd fence count (${count}) — one fence never closes` });
    }
  }
  return findings;
}

/**
 * Check 2 — tutorial Complete-Code parity: each `### \`src/...\`` block byte-matches
 * the real file (rstrip compare; an optional leading `// src/...` breadcrumb is
 * stripped), and every real src file is documented. Single-file apps (no src
 * headings, one src file) fall back to the section's lone fence.
 * @returns Findings
 */
function checkTutorialParity(): Finding[] {
  const findings: Finding[] = [];
  for (const example of fs.readdirSync(examplesDir, { withFileTypes: true })) {
    if (!example.isDirectory()) continue;
    const tutorialPath = path.join(examplesDir, example.name, "tutorial.mdx");
    const content = readFileOrNull(tutorialPath);
    if (content === null || !COMPLETE_CODE_RE.test(content)) continue;

    const lines = content.split("\n");
    const documented = new Map<string, string[]>();
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i]!.match(SRC_HEADING_RE);
      if (!m) continue;
      let j = i + 1;
      while (j < lines.length && !FENCE_RE.test(lines[j]!)) j++;
      const body = fenceBody(lines, j);
      if (body === null) {
        findings.push({ file: tutorialPath, message: `### src/${m[1]} — fence never closes` });
        continue;
      }
      documented.set(m[1]!, stripBreadcrumb(body));
      i = j + body.length + 1;
    }

    const srcRoot = path.join(examplesDir, example.name, "src");
    const srcFiles = collectFiles(srcRoot, [".ts", ".tsx", ".js", ".jsx", ".css", ".json"]).filter(
      (real) => path.relative(srcRoot, real) !== "vite-env.d.ts",
    );

    // Single-file fallback (guides/docs.md §Tutorial Docs): a tutorial with no src
    // headings and exactly one src file documents it as the section's lone fence.
    if (documented.size === 0 && srcFiles.length === 1) {
      const rel = path.relative(srcRoot, srcFiles[0]!);
      const section = completeCodeSection(lines);
      const fenceLines: number[] = [];
      for (let i = 0; i < section.length; i++) {
        if (FENCE_RE.test(section[i]!)) fenceLines.push(i);
      }
      if (fenceLines.length !== 2) {
        findings.push({
          file: tutorialPath,
          message: `single-file Complete Code section must hold exactly one fenced block (${fenceLines.length} fence lines found)`,
        });
      } else {
        const body = stripBreadcrumb(section.slice(fenceLines[0]! + 1, fenceLines[1]!));
        if (!blockMatchesFile(body, srcFiles[0]!)) {
          findings.push({
            file: tutorialPath,
            message: `src/${rel} Complete Code block drifts from the real file`,
          });
        }
      }
      continue;
    }

    for (const real of srcFiles) {
      const rel = path.relative(srcRoot, real);
      const block = documented.get(rel);
      if (block === undefined) {
        findings.push({
          file: tutorialPath,
          message: `src/${rel} exists but has no Complete Code block`,
        });
      } else if (!blockMatchesFile(block, real)) {
        findings.push({
          file: tutorialPath,
          message: `src/${rel} Complete Code block drifts from the real file`,
        });
      }
    }
  }
  return findings;
}

/**
 * Maps a site URL path to its .mdx or .astro file under docs/src/pages (index
 * pages serve their directory URL), mirroring doc-links' mapping.
 * @param urlPath The URL path (anchors/queries already stripped)
 * @returns The absolute file path, or null if no page matches
 */
function sitePageFile(urlPath: string): string | null {
  const candidates = [
    path.join(docsPagesDir, `${urlPath}.mdx`),
    path.join(docsPagesDir, urlPath, "index.mdx"),
    path.join(docsPagesDir, `${urlPath}.astro`),
    path.join(docsPagesDir, urlPath, "index.astro"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Check 3 — anchor resolution: every internal `#`-fragment link resolves against
 * the target page's heading slugs.
 * @returns Findings
 */
function checkAnchors(): Finding[] {
  const slugCache = new Map<string, Set<string>>();

  /**
   * Collects a page's heading-derived anchor slugs (cached per file).
   * @param file The absolute page path
   * @returns The set of valid anchors
   */
  function anchorsOf(file: string): Set<string> {
    const cached = slugCache.get(file);
    if (cached !== undefined) return cached;
    const slugs = new Set<string>();
    const content = readFileOrNull(file);
    if (content !== null) {
      let inFence = false;
      for (const line of content.split("\n")) {
        if (FENCE_RE.test(line)) {
          inFence = !inFence;
          continue;
        }
        if (inFence) continue;
        const imp = line.match(PACKAGE_DOC_IMPORT_RE);
        if (imp) {
          const target = path.join(projectRoot, ALIAS_DIRS[imp[1]!]!, imp[2]!);
          for (const slug of anchorsOf(target)) slugs.add(slug);
          continue;
        }
        const m = line.match(HEADING_RE);
        if (m) slugs.add(headingSlug(m[2]!));
      }
    }
    slugCache.set(file, slugs);
    return slugs;
  }

  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const file of collectMdxCorpus()) {
    const content = readFileOrNull(file);
    if (content === null) continue;
    for (const m of [...content.matchAll(SITE_LINK_RE), ...content.matchAll(SITE_HREF_RE)]) {
      const url = m[1]!;
      const anchor = m[2]!;
      const page = sitePageFile(url.split("#")[0]!.split("?")[0]!);
      if (page === null) continue; // page-existence is doc-links' job
      if (anchorsOf(page).has(anchor.toLowerCase())) continue;
      const message = `anchor #${anchor} in ${url} matches no heading on the target page`;
      const key = `${file}:${message}`;
      if (!seen.has(key)) {
        seen.add(key);
        findings.push({ file, message });
      }
    }
  }
  return findings;
}

/**
 * Parses a page's frontmatter block (leading `---` … `---`) into its raw lines.
 * @param content The page content
 * @returns The frontmatter body lines, or null if absent
 */
function frontmatterLines(content: string): string[] | null {
  if (!content.startsWith("---\n")) return null;
  const end = content.indexOf("\n---\n", 4);
  if (end === -1) return null;
  return content.slice(4, end).split("\n");
}

/**
 * Check 4 — wrapper validity: frontmatter completeness everywhere; import-rendering
 * wrappers carry no body content beyond imports, component tags, and
 * `<hr />` dividers. Site-authored pages (no package-doc import) skip the content rule.
 * @returns Findings
 */
function checkWrappers(): Finding[] {
  const findings: Finding[] = [];
  for (const file of collectFiles(docsPagesDir, [".mdx"])) {
    const content = readFileOrNull(file);
    if (content === null) continue;

    const fm = frontmatterLines(content);
    if (fm === null) {
      findings.push({ file, message: "no frontmatter block" });
      continue;
    }
    for (const key of ["title:", "description:", "layout:"]) {
      if (!fm.some((l) => l.trim().startsWith(key))) {
        findings.push({ file, message: `frontmatter missing ${key.replace(":", "")}` });
      }
    }

    const rel = path.relative(docsPagesDir, file).replace(/\.mdx$/, "");
    if (rel === "index" || rel.endsWith(`${path.sep}index`)) continue; // enumeration pages are sanctioned mixed content

    const body = content.slice(content.indexOf("\n---\n", 4) + 5);
    const isWrapper = body.split("\n").some((l) => PACKAGE_DOC_IMPORT_RE.test(l));
    if (!isWrapper) continue; // site-authored content page — frontmatter rules only

    for (const line of body.split("\n")) {
      const t = line.trim();
      if (t === "" || IMPORT_RE.test(t) || TAG_RE.test(t)) continue;
      findings.push({
        file,
        message: `wrapper carries content (zero-content rule): "${t.slice(0, 60)}"`,
      });
    }
  }
  return findings;
}

/**
 * Check 5 — nav/index registration: pages ↔ nav.ts agree both ways (learn,
 * reference, plugins, and ui sections); learn content
 * pages also appear in their enumeration page.
 * @returns Findings
 */
function checkRegistration(): Finding[] {
  const findings: Finding[] = [];
  const nav = readFileOrNull(navFile);
  if (nav === null) {
    findings.push({ file: navFile, message: "nav.ts unreadable" });
    return findings;
  }

  // Flatten nav entries, scoped per section: learn labels, reference slugs,
  // plugin names, headless/ui slugs.
  // Anchor at the navigation export: the file header may carry quoted strings
  // that are not nav data (the NavSection type union), and everything before
  // `reference:` would otherwise read as learn slugs.
  const navDataIdx = nav.indexOf("export const navigation");
  const navData = navDataIdx === -1 ? nav : nav.slice(navDataIdx);
  const referenceIdx = navData.indexOf("reference:");
  const pluginsIdx = navData.indexOf("plugins:");
  const headlessIdx = navData.indexOf("headless:");
  const uiIdx = navData.indexOf("ui:");
  const learnSlice = navData.slice(0, referenceIdx === -1 ? undefined : referenceIdx);
  const learnSlugs = new Set<string>();
  for (const m of learnSlice.matchAll(/"([^"]+)"/g)) learnSlugs.add(m[1]!.toLowerCase());

  const headlessSlugs = new Set<string>();
  if (headlessIdx !== -1) {
    const headlessEnd = uiIdx === -1 ? undefined : uiIdx;
    for (const m of navData.slice(headlessIdx, headlessEnd).matchAll(/"([^"]+)"/g))
      headlessSlugs.add(m[1]!.toLowerCase());
  }

  const uiSlugs = new Set<string>();
  if (uiIdx !== -1) {
    for (const m of navData.slice(uiIdx).matchAll(/"([^"]+)"/g)) uiSlugs.add(m[1]!.toLowerCase());
  }

  const pluginSlugs = new Set<string>();
  const referenceSlugs = new Map<string, Set<string>>();
  if (referenceIdx !== -1) {
    const refSlice = navData.slice(referenceIdx, pluginsIdx === -1 ? undefined : pluginsIdx);
    for (const pkg of refSlice.matchAll(/\{\s*(\w+):\s*\[([^\]]*)\]/g)) {
      const set = new Set<string>();
      // Drop { label, slug } objects from the array text first so only plain-string
      // entries match; their slug joins the set via its own capture.
      const plain = pkg[2]!.replace(/\{[^}]*\}/g, "");
      for (const slug of plain.matchAll(/"([^"]+)"/g)) set.add(slug[1]!.toLowerCase());
      for (const obj of pkg[2]!.matchAll(/slug:\s*"([^"]+)"/g)) set.add(obj[1]!.toLowerCase());
      referenceSlugs.set(pkg[1]!, set);
    }
  }
  if (pluginsIdx !== -1) {
    const pluginsEnd = headlessIdx !== -1 ? headlessIdx : uiIdx !== -1 ? uiIdx : undefined;
    for (const slug of navData.slice(pluginsIdx, pluginsEnd).matchAll(/"([^"]+)"/g))
      pluginSlugs.add(slug[1]!.toLowerCase());
  }

  const learnIndex = readFileOrNull(path.join(docsPagesDir, "learn", "index.mdx")) ?? "";
  const patternsIndex =
    readFileOrNull(path.join(docsPagesDir, "learn", "patterns", "index.mdx")) ?? "";

  const registered = {
    learn: new Set<string>(),
    reference: new Set<string>(),
    plugins: new Set<string>(),
    headless: new Set<string>(),
    ui: new Set<string>(),
  };
  for (const file of collectFiles(docsPagesDir, [".mdx", ".astro"])) {
    const rel = path.relative(docsPagesDir, file).replace(/\.(mdx|astro)$/, "");
    if (rel === "index" || rel.endsWith("/index")) continue;
    const parts = rel.split(path.sep);
    const section = parts[0]!;
    const slug = parts[parts.length - 1]!; // nav registers leaf slugs

    if (section === "learn") {
      registered.learn.add(rel);
      if (!learnSlugs.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
      const enumeration = rel.startsWith("learn/patterns/")
        ? patternsIndex
        : rel === "learn/quick-start"
          ? ""
          : learnIndex;
      const url = `/${rel.split(path.sep).join("/")}`;
      if (
        enumeration &&
        !enumeration.includes(`(${url})`) &&
        !enumeration.includes(`href="${url}"`)
      ) {
        findings.push({
          file,
          message: `page not listed in its enumeration page (${rel.startsWith("learn/patterns/") ? "learn/patterns/index.mdx" : "learn/index.mdx"})`,
        });
      }
    } else if (section === "reference") {
      registered.reference.add(rel);
      const pkg = parts[1]!;
      const entry = referenceSlugs.get(pkg);
      if (entry === undefined || !entry.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "headless") {
      registered.headless.add(rel);
      if (!headlessSlugs.has(slug.toLowerCase())) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "ui") {
      registered.ui.add(rel);
      if (!uiSlugs.has(slug.toLowerCase())) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    } else if (section === "plugins") {
      registered.plugins.add(rel);
      if (!pluginSlugs.has(slug)) {
        findings.push({ file, message: `page not registered in nav.ts (${rel})` });
      }
    }
  }

  // Reverse direction: a nav entry with no page is a dead sidebar link.
  for (const slug of learnSlugs) {
    if (["concepts", "patterns", "tutorials"].includes(slug)) continue; // group keys, not pages
    const candidates = [
      `learn/concepts/${slug}`,
      `learn/patterns/${slug}`,
      `learn/tutorials/${slug}`,
      `learn/${slug}`,
    ];
    if (!candidates.some((c) => registered.learn.has(c))) {
      findings.push({ file: navFile, message: `nav.ts learn entry "${slug}" matches no page` });
    }
  }
  for (const [pkg, slugs] of referenceSlugs) {
    for (const slug of slugs) {
      if (!registered.reference.has(`reference/${pkg}/${slug}`)) {
        findings.push({
          file: navFile,
          message: `nav.ts reference entry ${pkg}/${slug} matches no page`,
        });
      }
    }
  }
  for (const slug of headlessSlugs) {
    if (!registered.headless.has(`headless/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts headless entry "${slug}" matches no page` });
    }
  }
  for (const slug of uiSlugs) {
    if (!registered.ui.has(`ui/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts ui entry "${slug}" matches no page` });
    }
  }
  for (const slug of pluginSlugs) {
    if (!registered.plugins.has(`plugins/${slug}`)) {
      findings.push({ file: navFile, message: `nav.ts plugins entry "${slug}" matches no page` });
    }
  }
  return findings;
}

/**
 * Check 6 — example conventions: the mechanically detectable code-style rules
 * from guides/docs.md. `children` props are never typed `unknown`, Internal
 * Mechanics details blocks are gone, alert callouts carry no icon spans and no
 * blockquote warning markers, jsx/tsx fences carry no function-wrapped
 * `class`/`style`/`title`/`href`/`id` attributes, `css()`/`style()` object
 * arguments are always multiline, and styling calls never dangle — the object
 * argument's opening brace hugs the call line (`style({`, `style('card', {`,
 * `}, {` join). For `packages/css/docs` fences, every object
 * literal breaks across lines (one property per line, single-property objects
 * included; type literals, destructuring, and comment interiors exempt) and
 * neither dangles nor opens on its own line — it hugs the call or the
 * preceding argument; real source (tests, example `src/`) follows the
 * formatter instead (sole-arg hug, multi-arg one-per-line) and Complete-Code
 * tutorial fences mirror their files, so both detectors stay css-docs-scoped.
 * Other packages are pending the batched migration. JSX is the only example
 * syntax; the rule stays audit-enforced. Each finding names its construct.
 * @param corpus Every mdx file in scope
 * @returns Findings (one per offending line)
 */
/** Quote-aware `[`/`]` delta so object openers inside arrays are exempt. */
function arrayDepthDelta(line: string): number {
  const chars = line.split("");
  let quote: string | null = null;
  let delta = 0;
  let i = 0;
  while (i < chars.length) {
    const c = chars[i]!;
    if (quote) {
      if (c === "\\") {
        i += 2;
        continue;
      }
      if (c === quote) quote = null;
    } else if (c === '"' || c === "'" || c === "`") {
      quote = c;
    } else if (c === "[") {
      delta += 1;
    } else if (c === "]") {
      delta -= 1;
    }
    i += 1;
  }
  return delta;
}

function checkExampleConventions(corpus: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of corpus) {
    const content = readFileOrNull(file);
    if (content === null) continue;
    let inJsxFence = false;
    let inCodeFence = false;
    let arrayDepth = 0;
    const cssDocsScope = file.replace(/\\/g, "/").includes("packages/css/docs/");
    for (const [idx, line] of content.split("\n").entries()) {
      const lineNo = idx + 1;
      if (FENCE_RE.test(line)) {
        inJsxFence = JSX_FENCE_RE.test(line);
        inCodeFence = CODE_FENCE_RE.test(line);
        arrayDepth = 0;
        continue;
      }
      arrayDepth += arrayDepthDelta(maskLineComment(line));
      if (CHILDREN_UNKNOWN_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: children prop typed unknown — use HellaChildren from @hellajs/dom`,
        });
      }
      if (INTERNAL_MECHANICS_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: Internal Mechanics details block — internal implementation is not documented`,
        });
      }
      if (ALERT_ICON_SPAN_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: alert icon span — the alert template carries content only`,
        });
      }
      if (BLOCKQUOTE_WARN_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: blockquote warning marker — lead with a bold label instead`,
        });
      }
      if (inJsxFence && WRAPPED_ATTR_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: function-wrapped attribute — write the value directly`,
        });
      }
      if (INLINE_CSS_OBJECT_RE.test(line)) {
        findings.push({
          file,
          message: `line ${lineNo}: single-line css()/style() object argument — break it across lines`,
        });
      }
      if (inCodeFence && cssDocsScope) {
        const code = maskLineComment(line);
        if (hasSingleLineObject(code)) {
          findings.push({
            file,
            message: `line ${lineNo}: single-line object literal — break it across lines, one property per line (single-property objects included)`,
          });
        } else if (DANGLING_STYLING_CALL_RE.test(code)) {
          findings.push({
            file,
            message: `line ${lineNo}: dangling styling call — the object argument's opening brace hugs the call line (style({ / style('card', { / }, { join)`,
          });
        } else if (arrayDepth === 0 && LONE_OBJECT_OPENER_RE.test(line)) {
          findings.push({
            file,
            message: `line ${lineNo}: object literal opens on its own line — hug it against the call or the preceding argument`,
          });
        }
      }
    }
  }
  return findings;
}

/**
 * Check 7 — table delimiter parity: outside code fences, a header row starting
 * with `|` whose next line is a delimiter row must declare the same cell count
 * (an escaped `\|` does not split a cell). GFM refuses the whole table on a
 * mismatch, rendering it as prose. Detection anchors on the delimiter-shaped
 * second row, so prose starting with `|` cannot false-positive; data-row width
 * deviations render survivably under GFM and stay unchecked.
 * @param corpus Every mdx file in scope
 * @returns Findings (one per mismatched delimiter row)
 */
function checkTableParity(corpus: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of corpus) {
    const content = readFileOrNull(file);
    if (content === null) continue;
    const lines = content.split("\n");
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      if (FENCE_RE.test(line)) {
        inFence = !inFence;
        continue;
      }
      const trimmed = line.trim();
      if (inFence || !trimmed.startsWith("|") || i >= lines.length - 1) continue;
      const delimiter = lines[i + 1]!.trim();
      if (!TABLE_DELIM_RE.test(delimiter)) continue;
      const headerCells = countCells(trimmed);
      const delimiterCells = countCells(delimiter);
      if (headerCells !== delimiterCells) {
        findings.push({
          file,
          message: `line ${i + 2}: table delimiter row carries ${delimiterCells} cells against header's ${headerCells} — GFM refuses the table, rendering it as prose`,
        });
      }
    }
  }
  return findings;
}

/**
 * Markdown files check 8 scans beyond the mdx corpus: root and site READMEs,
 * every package's `README.md` and `{pkg}-comparison.md`, every plugin's
 * `README.md`, and `guides/*.md` (the rule's own examples obey the rule).
 * @returns Absolute file paths
 */
function collectObjectLiteralCorpus(): string[] {
  const files: string[] = [];
  const pushIfExists = (file: string): void => {
    if (fs.existsSync(file)) files.push(file);
  };
  pushIfExists(path.join(projectRoot, "README.md"));
  pushIfExists(path.join(projectRoot, "docs", "README.md"));
  for (const entry of fs.readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const pkgDir = path.join(packagesDir, entry.name);
    pushIfExists(path.join(pkgDir, "README.md"));
    pushIfExists(path.join(pkgDir, `${entry.name}-comparison.md`));
  }
  for (const entry of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
    if (entry.isDirectory()) pushIfExists(path.join(pluginsDir, entry.name, "README.md"));
  }
  files.push(...collectFiles(guidesDir, [".md"]));
  return files;
}

/** Finding text for one unbroken literal. */
function describeUnbroken(hit: UnbrokenLiteral): string {
  return `line ${hit.line}: single-line ${hit.kind} with ${hit.members} members — break it across lines, one member per line`;
}

/**
 * Check 8 — object-literal break: every object literal, type literal, and
 * interface body with two or more members in a ts/tsx/js/jsx fence (or an
 * astro fence's frontmatter) breaks across lines, one member per line
 * (`guides/docs.md` §Example Code Style). AST-accurate via
 * `utils/object-literals.ts` after its fence preparation; destructuring,
 * JSX containers, blocks, and comment interiors never trip it. Corpus: the mdx corpus, the
 * READMEs, comparison docs and guides from `collectObjectLiteralCorpus`, and
 * the site demos under `docs/src/demos/`. Skill fences belong to
 * `vp run skills-check`.
 * @param corpus Every mdx file in scope
 * @returns Findings (one per offending literal)
 */
function checkObjectLiterals(corpus: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of [...corpus, ...collectObjectLiteralCorpus()]) {
    if (readFileOrNull(file) === null) continue;
    const blocks = extractBlocks(file, OBJECT_LITERAL_LANGS);
    for (const hit of findUnbrokenLiteralsInBlocks(blocks)) {
      findings.push({ file, message: describeUnbroken(hit) });
    }
  }
  for (const demo of collectFiles(demosDir, [".ts", ".tsx"])) {
    const content = readFileOrNull(demo);
    if (content === null) continue;
    const lang = demo.endsWith(".tsx") ? "tsx" : "ts";
    for (const hit of findUnbrokenLiterals(content, lang)) {
      findings.push({ file: demo, message: describeUnbroken(hit) });
    }
  }
  return findings;
}

async function main(): Promise<void> {
  try {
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

    for (const f of findings) {
      logger.info(`${path.relative(projectRoot, f.file)} — ${f.message}`);
    }

    if (findings.length === 0) {
      logger.success(`Docs structure clean (${corpus.length} mdx files, 8 checks)`);
      process.exit(0);
    }
    logger.error(`${findings.length} structure finding(s)`);
    process.exit(1);
  } catch (error) {
    logger.error("Structure check failed", error as Error);
    process.exit(1);
  }
}

if (process.argv[1] === import.meta.filename) {
  main().catch((error: Error) => {
    logger.error("Fatal error:", error);
    process.exit(1);
  });
}
