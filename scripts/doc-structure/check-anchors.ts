import path from "node:path";
import { fileExistsSync, projectRoot } from "../utils/index.ts";
import type { Finding } from "./finding.ts";
import { collectMdxCorpus, docsPagesDir, readFileOrNull } from "./corpus.ts";
import { FENCE_RE, PACKAGE_DOC_IMPORT_RE } from "./markdown.ts";

const SITE_LINK_RE = /\]\((\/[^)\s]+#([^)\s]+))\)/g;
const SITE_HREF_RE = /href="(\/[^"\s]+#([^"\s]+))"/g;
const HEADING_RE = /^(#{1,6})\s+(.+?)\s*#*\s*$/;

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
    if (fileExistsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Check 3 — anchor resolution: every internal `#`-fragment link resolves against
 * the target page's heading slugs.
 * @returns Findings
 */
export function checkAnchors(): Finding[] {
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
