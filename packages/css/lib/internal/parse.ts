/**
 * @internal
 * Splits CSS text into its top-level rules at brace-depth boundaries: braces
 * inside quoted CSS strings never count toward depth, and an unquoted `;` at
 * depth 0 ends a block-less statement segment (@import carries no braces).
 * A non-empty trailing tail (text not ending on a segment boundary) is a
 * final segment. Shared by registration (one emission injects as several
 * CSSOM rules) and adoption (delivered sheet text splits into the same
 * segments the client re-registers).
 */
export function splitTopLevelRules(cssText: string): string[] {
  const rules: string[] = [];
  let depth = 0;
  let start = 0;
  let i = 0;
  let quote: string | null = null;
  const len = cssText.length;
  while (i < len) {
    const ch = cssText[i++] as string;
    if (quote !== null) {
      // A backslash escapes the next character inside a CSS string.
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        rules.push(cssText.slice(start, i));
        start = i;
      }
    } else if (ch === ";" && depth === 0) {
      // A depth-0 ";" ends a block-less statement segment (statements carry
      // no braces). Declaration text never hits this boundary: top-level bare
      // declarations throw in process(), nested ones sit at depth >= 1.
      rules.push(cssText.slice(start, i));
      start = i;
    }
  }
  if (start < len) rules.push(cssText.slice(start));
  return rules;
}
