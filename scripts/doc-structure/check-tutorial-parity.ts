import fs from "node:fs";
import path from "node:path";
import { walkFiles } from "../utils/index.ts";
import type { Finding } from "./finding.ts";
import { examplesDir, readFileOrNull } from "./corpus.ts";
import { FENCE_RE } from "./markdown.ts";

const COMPLETE_CODE_RE = /^## Complete Code/m;
const SRC_HEADING_RE = /^### `src\/(.+)`$/;
const SECTION_END_RE = /^## /;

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
 * Check 2 — tutorial Complete-Code parity: each `### \`src/...\`` block byte-matches
 * the real file (rstrip compare; an optional leading `// src/...` breadcrumb is
 * stripped), and every real src file is documented. Single-file apps (no src
 * headings, one src file) fall back to the section's lone fence.
 * @returns Findings
 */
export function checkTutorialParity(): Finding[] {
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
    const srcFiles = walkFiles(srcRoot, [".ts", ".tsx", ".js", ".jsx", ".css", ".json"]).filter(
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
