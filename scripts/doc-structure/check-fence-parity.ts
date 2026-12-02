import type { Finding } from "./finding.ts";
import { readFileOrNull } from "./corpus.ts";
import { FENCE_RE } from "./markdown.ts";

/**
 * Check 1 — fence parity: every mdx has an even top-level fence count.
 * @param corpus Every mdx file in scope
 * @returns Findings (one per file with an odd count)
 */
export function checkFenceParity(corpus: string[]): Finding[] {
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
