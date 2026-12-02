import {
  OBJECT_LITERAL_LANGS,
  findUnbrokenLiterals,
  findUnbrokenLiteralsInBlocks,
  walkFiles,
} from "../utils/index.ts";
import type { UnbrokenLiteral } from "../utils/index.ts";
import { extractBlocks } from "../snippets/blocks.ts";
import type { Finding } from "./finding.ts";
import { collectObjectLiteralCorpus, demosDir, readFileOrNull } from "./corpus.ts";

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
export function checkObjectLiterals(corpus: string[]): Finding[] {
  const findings: Finding[] = [];
  for (const file of [...corpus, ...collectObjectLiteralCorpus()]) {
    if (readFileOrNull(file) === null) continue;
    const blocks = extractBlocks(file, OBJECT_LITERAL_LANGS);
    for (const hit of findUnbrokenLiteralsInBlocks(blocks)) {
      findings.push({ file, message: describeUnbroken(hit) });
    }
  }
  for (const demo of walkFiles(demosDir, [".ts", ".tsx"])) {
    const content = readFileOrNull(demo);
    if (content === null) continue;
    const lang = demo.endsWith(".tsx") ? "tsx" : "ts";
    for (const hit of findUnbrokenLiterals(content, lang)) {
      findings.push({ file: demo, message: describeUnbroken(hit) });
    }
  }
  return findings;
}
