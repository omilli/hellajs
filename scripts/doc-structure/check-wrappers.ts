import path from "node:path";
import { walkFiles } from "../utils/index.ts";
import type { Finding } from "./finding.ts";
import { docsPagesDir, readFileOrNull } from "./corpus.ts";
import { PACKAGE_DOC_IMPORT_RE } from "./markdown.ts";

const IMPORT_RE = /^import\s.+/;
const TAG_RE = /^<[A-Za-z][\w.]*\s[^>]*\/?>$|^<[A-Za-z][\w.]*>.*<\/[A-Za-z][\w.]*>$/;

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
export function checkWrappers(): Finding[] {
  const findings: Finding[] = [];
  for (const file of walkFiles(docsPagesDir, [".mdx"])) {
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
