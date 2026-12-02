import type { Finding } from "./finding.ts";
import { readFileOrNull } from "./corpus.ts";
import { FENCE_RE } from "./markdown.ts";

const TABLE_DELIM_RE = /^\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?$/;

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
export function checkTableParity(corpus: string[]): Finding[] {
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
