import { parse } from "@babel/parser";

/**
 * Object-literal break detector (`guides/docs.md` §Example Code Style): finds
 * object literals, type literals, and interface bodies with two or more
 * members whose members are not one per line. AST-accurate via `@babel/parser`,
 * so destructuring patterns, JSX expression containers, block statements,
 * string interiors, and comments never trip it. Pure over a code string:
 * `doc-structure.ts` and `skills-check.ts` pair it with `snippets/blocks.ts`
 * `extractBlocks` for markdown and map lines back to the file themselves.
 *
 * Fences are not always parseable as tagged: `jsx` fences carry TypeScript,
 * exercise blanks leave an empty block comment after `=`, and statement-level adjacent JSX elements
 * make Babel throw (it applies no ASI before `<`, unlike TypeScript). A
 * swallowed parse failure reads as "no findings", so `prepareCode`
 * neutralizes each case without moving an existing token and the parse
 * retries with the TS+JSX superset; only genuinely unparseable fragments
 * (pseudo-syntax, bare object members) yield null, and callers must treat
 * those as unchecked, never as clean.
 */

/** A code block's provenance: 1-based line of its first content line, language tag, text. Structural twin of `snippets/blocks.ts` `MarkdownBlock`. */
export interface CodeBlock {
  line: number;
  lang: string;
  text: string;
}

/** A literal that must break: 1-based line of its opening brace within the scanned text. */
export interface UnbrokenLiteral {
  line: number;
  kind: "object literal" | "type literal" | "interface body";
  members: number;
}

/** Fence language tags the check reads: JS/TS plus `astro` (frontmatter only). */
export const OBJECT_LITERAL_LANGS = new Set([
  "ts",
  "tsx",
  "typescript",
  "js",
  "jsx",
  "javascript",
  "mjs",
  "cjs",
  "astro",
]);

/** Minimal AST node shape this module reads (structural; `@babel/types` is not a direct dependency). */
interface AstNode {
  type: string;
  loc: { start: { line: number; column: number }; end: { line: number; column: number } };
  properties?: AstNode[];
  members?: AstNode[];
  body?: AstNode[];
  [key: string]: unknown;
}

const MEMBER_NODES: Record<
  string,
  { kind: UnbrokenLiteral["kind"]; membersOf: (n: AstNode) => AstNode[] }
> = {
  ObjectExpression: { kind: "object literal", membersOf: (n) => n.properties ?? [] },
  TSTypeLiteral: { kind: "type literal", membersOf: (n) => n.members ?? [] },
  TSInterfaceBody: { kind: "interface body", membersOf: (n) => n.body ?? [] },
};

const SKIP_KEYS = new Set([
  "loc",
  "start",
  "end",
  "range",
  "extra",
  "leadingComments",
  "trailingComments",
  "innerComments",
]);

const SUPERSET: ("typescript" | "jsx")[] = ["typescript", "jsx"];

/** Plugin sets to try in order: the tag's own first, the TS+JSX superset second (a `jsx` fence may carry TypeScript). */
function parseAttempts(lang: string): ("typescript" | "jsx")[][] {
  if (lang === "ts" || lang === "typescript" || lang === "astro") return [["typescript"], SUPERSET];
  return [SUPERSET];
}

/**
 * Quote-, comment-, and template-aware running bracket depth across lines
 * (regex literals are not tracked). State carries across `after` calls.
 */
function depthScanner(): { after(line: string): number } {
  let depth = 0;
  let state: "code" | "'" | '"' | "`" = "code";
  let blockComment = false;
  const interpolations: number[] = []; // depth at which an open `${` started
  return {
    after(line: string): number {
      for (let i = 0; i < line.length; i++) {
        const c = line[i]!;
        if (blockComment) {
          if (c === "*" && line[i + 1] === "/") {
            blockComment = false;
            i++;
          }
          continue;
        }
        if (state === "`") {
          if (c === "\\") i++;
          else if (c === "`") state = "code";
          else if (c === "$" && line[i + 1] === "{") {
            interpolations.push(depth);
            depth++;
            state = "code";
            i++;
          }
          continue;
        }
        if (state !== "code") {
          if (c === "\\") i++;
          else if (c === state) state = "code";
          continue;
        }
        if (c === "/" && line[i + 1] === "/") break;
        if (c === "/" && line[i + 1] === "*") {
          blockComment = true;
          i++;
          continue;
        }
        if (c === '"' || c === "'" || c === "`") {
          state = c;
          continue;
        }
        if (c === "{" || c === "(" || c === "[") depth++;
        else if (c === "}" || c === ")" || c === "]") {
          depth--;
          if (c === "}" && interpolations[interpolations.length - 1] === depth) {
            interpolations.pop();
            state = "`";
          }
        }
      }
      return depth;
    },
  };
}

/**
 * Neutralizes the fence shapes Babel cannot parse as tagged, without moving
 * any existing token (every character keeps its line and column): `astro`
 * keeps only its frontmatter, exercise blanks (the empty block comment) become `null`, and a
 * statement-level JSX closer followed by another element gets a `;` appended
 * at the line end (inside a parent element the `;` is a text child).
 * @param code The fence text
 * @param lang Fence language tag
 * @returns Text Babel can parse wherever the fence is real code
 */
export function prepareCode(code: string, lang: string): string {
  const lines = code.split("\n");
  if (lang === "astro") {
    const open = lines.findIndex((l) => l.trim() === "---");
    const close = open === -1 ? -1 : lines.findIndex((l, i) => i > open && l.trim() === "---");
    return lines
      .map((l, i) => (open !== -1 && close > open && i > open && i < close ? l : ""))
      .join("\n");
  }
  const scanner = depthScanner();
  return lines
    .map((line, i) => {
      const depth = scanner.after(line);
      const trimmed = line.trim();
      // the next statement, past blank lines and result comments
      const next =
        lines
          .slice(i + 1)
          .map((l) => l.trim())
          .find((t) => t !== "" && !t.startsWith("//")) ?? "";
      const jsxCloser = /(?:\/>|<\/[A-Za-z][\w.]*>)$/.test(trimmed);
      if (depth === 0 && jsxCloser && next.startsWith("<") && !next.startsWith("</"))
        return `${line};`;
      return line;
    })
    .map((l) => l.replaceAll("/**/", "null"))
    .join("\n");
}

/**
 * Parses a fence as tagged after preparation, retrying with the TS+JSX superset.
 * @param code The fence text
 * @param lang Fence language tag
 * @returns The program node, or null when the fragment is not real code (pseudo-syntax, bare object members)
 */
export function parseFence(code: string, lang: string): AstNode | null {
  if (!OBJECT_LITERAL_LANGS.has(lang)) return null;
  const prepared = prepareCode(code, lang);
  for (const plugins of parseAttempts(lang)) {
    try {
      const ast = parse(prepared, {
        sourceType: "unambiguous",
        plugins,
        errorRecovery: true,
        attachComment: false,
      });
      return ast.program as unknown as AstNode;
    } catch {
      // next plugin set
    }
  }
  return null;
}

/** Depth-first walk over every AST child node, `visit` first. */
function walk(node: AstNode, visit: (node: AstNode) => void): void {
  visit(node);
  for (const key of Object.keys(node)) {
    if (SKIP_KEYS.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) {
      for (const child of value) if (isAstNode(child)) walk(child, visit);
    } else if (isAstNode(value)) {
      walk(value, visit);
    }
  }
}

/** Whether a value is a Babel node (has a string `type`). */
function isAstNode(value: unknown): value is AstNode {
  return typeof value === "object" && value !== null && typeof (value as AstNode).type === "string";
}

/** Whether every member sits on its own line between the braces (the guide's break shape). */
function isExpanded(node: AstNode, members: AstNode[]): boolean {
  if (members.length === 0) return true;
  if (members[0]!.loc.start.line <= node.loc.start.line) return false;
  for (let i = 1; i < members.length; i++) {
    if (members[i]!.loc.start.line <= members[i - 1]!.loc.end.line) return false;
  }
  return node.loc.end.line > members[members.length - 1]!.loc.end.line;
}

/**
 * Finds object literals, type literals, and interface bodies with two or more
 * members that are not broken one member per line.
 * @param code The code text to scan
 * @param lang Fence language tag (`ts`, `tsx`, `jsx`, ...); other tags return no findings
 * @returns Findings in document order
 */
export function findUnbrokenLiterals(code: string, lang: string): UnbrokenLiteral[] {
  const program = parseFence(code, lang);
  if (program === null) return []; // not real code (pseudo-syntax, bare members): doc-snippets reports those
  const found: UnbrokenLiteral[] = [];
  walk(program, (node) => {
    const spec = MEMBER_NODES[node.type];
    if (spec === undefined) return;
    const members = spec.membersOf(node);
    if (members.length < 2 || isExpanded(node, members)) return;
    found.push({ line: node.loc.start.line, kind: spec.kind, members: members.length });
  });
  return found.sort((a, b) => a.line - b.line);
}

/**
 * Scans extracted code blocks and lifts each finding to its file line.
 * @param blocks Code blocks with 1-based first-content lines
 * @returns Findings with absolute file lines, in document order
 */
export function findUnbrokenLiteralsInBlocks(
  blocks: readonly CodeBlock[],
): (UnbrokenLiteral & { block: CodeBlock })[] {
  return blocks.flatMap((block) =>
    findUnbrokenLiterals(block.text, block.lang).map((hit) => ({
      ...hit,
      line: block.line + hit.line - 1,
      block,
    })),
  );
}
