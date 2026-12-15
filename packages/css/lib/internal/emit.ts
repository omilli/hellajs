import { isFunction, isNumber, isObject, isPlainObject, isString } from "./core";
import type { CSSObject } from "../types";

/**
 * One indentation level of the pretty-printed emission: two spaces.
 */
const INDENT = "  ";

/**
 * @internal
 * The `n`-level indentation prefix every emission line at depth `n` carries.
 */
export function pad(n: number): string {
  return INDENT.repeat(n);
}

/**
 * @internal
 * Wraps a body in a pretty-printed block at the given nesting depth: indented
 * `head {`, body one level deeper, closing `}` realigned with the head. An
 * empty body emits the inline empty block (a null-only at-rule body, an empty
 * object).
 */
export function wrapBlock(head: string, body: string, indent = 0): string {
  return body ? `${pad(indent)}${head} {\n${body}\n${pad(indent)}}` : `${pad(indent)}${head} {}`;
}

const AMP_REGEX = /&/g;
const CAMEL_REGEX = /[A-Z]/g;

/**
 * Kebab-case property names whose numeric values stay unitless; both key spellings
 * resolve through the kebab conversion in process() (camelCase keys convert before
 * the lookup, kebab-case keys are their own kebab form). Every other property appends
 * `px` to numeric values (px-by-default with a unitless allowlist — the inverse,
 * a length-property list, is unbounded and drifts with CSS). `--` custom properties never
 * take a unit; they bypass this set via the custom-property key check in process().
 */
const UNITLESS_PROPERTIES = new Set([
  "animation-iteration-count",
  "aspect-ratio",
  "border-image-outset",
  "border-image-slice",
  "border-image-width",
  "column-count",
  "columns",
  "flex",
  "flex-grow",
  "flex-positive",
  "flex-shrink",
  "flex-negative",
  "flex-order",
  "grid-area",
  "grid-row",
  "grid-row-end",
  "grid-row-span",
  "grid-row-start",
  "grid-column",
  "grid-column-end",
  "grid-column-span",
  "grid-column-start",
  "font-weight",
  "line-clamp",
  "line-height",
  "opacity",
  "order",
  "orphans",
  "scale",
  "tab-size",
  "widows",
  "z-index",
  "zoom",
  "fill-opacity",
  "flood-opacity",
  "stop-opacity",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-miterlimit",
  "stroke-opacity",
  "stroke-width",
]);

/**
 * At-rule prefixes that wrap style declarations (as opposed to defining top-level constructs).
 */
const CONDITIONAL_AT_RULES = ["@media", "@container", "@supports", "@starting-style"] as const;

/**
 * Composes a nested selector key against the active parent selector, one
 * top-level comma part at a time: a part carrying `&` substitutes the parent
 * at every occurrence; a part without one composes as a descendant when a
 * parent is in scope (scoped `.{name}` or any nested key under a non-empty
 * global selector); with no parent in scope parts stay raw, so top-level
 * global keys are unwrapped. Authored spacing survives: parts compose from
 * their raw slices (`&` substitution and raw parts keep the spacing around
 * each comma; only a descendant-composed part trims, the parent prefix
 * supplying its own boundary). Commas inside parens, brackets, or quoted
 * strings (`:is(a, b)`, `[data-x="a,b"]`) never split a part — the walk
 * tracks depth and quotes the same way `splitTopLevelRules` tracks braces.
 */
function composeNestedSelector(key: string, selector: string): string {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  let i = 0;
  let quote: string | null = null;
  const len = key.length;
  while (i < len) {
    const ch = key[i++] as string;
    if (quote !== null) {
      // A backslash escapes the next character inside a quoted attribute string.
      if (ch === "\\") i++;
      else if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === "(" || ch === "[") depth++;
    else if (ch === ")" || ch === "]") depth--;
    else if (ch === "," && depth === 0) {
      parts.push(key.slice(start, i - 1));
      start = i;
    }
  }
  parts.push(key.slice(start));

  const composed: string[] = [];
  let p = 0;
  const partsLen = parts.length;
  while (p < partsLen) {
    const part = parts[p++] as string;
    // Raw slices keep the authored spacing around each comma (`&` substitution
    // and verbatim parts); only a descendant-composed part trims — the parent
    // prefix supplies its own leading boundary.
    if (part.includes("&")) {
      composed.push(part.replace(AMP_REGEX, selector));
    } else if (selector) {
      composed.push(`${selector} ${part.trim()}`);
    } else {
      composed.push(part);
    }
  }
  return composed.join(",");
}

/**
 * @internal
 * Recursively traverses a CSS object and builds the final CSS string.
 * Conditional at-rules (@media, @container, @supports, @starting-style) inherit
 * the active parent selector (any nested selector); with no selector in scope,
 * a conditional at-rule body containing direct style declarations throws. A
 * top-level entry (css()/removeCss()) with direct declarations under non-`@`
 * keys likewise throws — no selector is in scope (`@`-prefixed scalar keys are
 * block-less statements, emitted `@key value;` and hoisted ahead of all
 * braced text in the same call's emission, mirroring the client placement).
 * Definitional at-rules (@keyframes, @font-face, @layer, etc.) always process
 * content with an empty selector; their direct declarations emit bare, one
 * `prop: value;` line per declaration (e.g. inside `@font-face { … }`). Nested selector keys
 * compose per top-level comma part against the parent selector: a part carrying `&` substitutes
 * it at every occurrence, a part without one becomes a descendant, and with no parent in scope
 * parts stay raw. Commas inside parens, brackets, or quotes never split a part. CamelCase property
 * keys convert to kebab-case.
 * The `content` property auto-quotes unquoted strings. Array values join with
 * commas. Numeric values append `px` except on unitless properties and `--` custom
 * properties. Null and undefined values are skipped. Function values throw —
 * reactive values belong to `vars()`.
 *
 * Exported so removeCss can re-derive the same text — deterministic: the same
 * object always produces the same text.
 *
 * Output is pretty-printed: one declaration per line (`prop: value;`, trailing
 * semicolon), two-space indentation per nesting level, segments of one frame
 * joined with a single newline — blank lines appear only at cssText()'s
 * registration joins, never inside one emission.
 *
 * @param obj CSS object to process
 * @param selector Parent selector for nesting resolution
 * @param isTopLevel True only at the css()/removeCss() entry calls; every recursion and
 * derived rule builder (keyframes steps, scoped styles) passes false
 * @param indent Nesting depth of this frame's lines (at-rule bodies recurse one deeper)
 */
export function process(obj: CSSObject, selector: string, isTopLevel: boolean, indent = 0): string {
  const rules: string[] = [];
  const properties: string[] = [];
  const statements: string[] = [];
  let hasDirectDeclaration = false;
  const keys = Object.keys(obj);
  let i = 0;
  const len = keys.length;

  while (i < len) {
    const key = keys[i++] as string;
    const value = obj[key];
    if (value == null) continue;

    if (isObject(value) && !Array.isArray(value)) {
      if (key.startsWith("@")) {
        let isConditional = false;
        let ci = 0;
        const cLen = CONDITIONAL_AT_RULES.length;
        while (ci < cLen) {
          if (key.startsWith(CONDITIONAL_AT_RULES[ci]!)) {
            isConditional = true;
            break;
          }
          ci++;
        }
        if (isConditional && !selector) {
          // Direct declarations with no selector would emit a selector-less block
          // the browser silently drops — reject loudly instead.
          const body = value as CSSObject;
          const bodyKeys = Object.keys(body);
          let bi = 0;
          const bLen = bodyKeys.length;
          while (bi < bLen) {
            const bodyValue = body[bodyKeys[bi++] as string];
            if (bodyValue != null && !isPlainObject(bodyValue)) {
              throw new Error(
                `[css] conditional at-rule "${key}" contains declarations with no selector — nest selectors under the at-rule`,
              );
            }
          }
        }
        const nestedCss =
          isConditional && selector
            ? process(value as CSSObject, selector, false, indent + 1)
            : process(value as CSSObject, "", false, indent + 1);
        rules.push(wrapBlock(key, nestedCss, indent));
      } else {
        rules.push(
          process(value as CSSObject, composeNestedSelector(key, selector), false, indent),
        );
      }
    } else {
      if (isFunction(value)) {
        throw new Error(
          `[css] function values are not supported in css objects — use vars() for reactive values, key: ${key}`,
        );
      }
      // @-prefixed scalar keys are block-less at-statements (@import, @charset,
      // @namespace): the value is the statement body, not a declaration. They
      // lead the emitted text (statements must precede every rule) and take no
      // scope, like definitional at-rules.
      if (key.startsWith("@")) {
        statements.push(`${key} ${Array.isArray(value) ? value.join(", ") : String(value)};`);
        continue;
      }
      const isCustom = key.startsWith("--");
      const property = isCustom
        ? key
        : key.replace(CAMEL_REGEX, (match) => `-${match.toLowerCase()}`);
      let cssValue: string;
      if (Array.isArray(value)) {
        cssValue = value.join(", ");
      } else if (isNumber(value) && !isCustom && !UNITLESS_PROPERTIES.has(property)) {
        cssValue = `${value}px`;
      } else {
        cssValue = String(value);
      }

      if (
        property === "content" &&
        isString(value) &&
        !value.startsWith('"') &&
        !value.startsWith("'")
      ) {
        cssValue = `"${value}"`;
      }

      if (isTopLevel) hasDirectDeclaration = true;
      properties.push(`${property}: ${cssValue}`);
    }
  }

  // A top-level entry with direct declarations would emit selector-less text the
  // platform silently drops — reject loudly instead.
  if (isTopLevel && hasDirectDeclaration) {
    throw new Error(
      "[css] top-level declarations have no selector — nest them under a selector or at-rule",
    );
  }
  const segments: string[] = [];
  let si = 0;
  const statementLen = statements.length;
  while (si < statementLen) {
    segments.push(`${pad(indent)}${statements[si++] as string}`);
  }
  if (properties.length === 0) {
    // Statements, then nested rules as sibling blocks at this frame's depth.
    // The registerText split segments on depth-0 ";" and closing braces, so
    // each piece stays whole.
    segments.push(...rules);
    return segments.join("\n");
  }
  // No active selector: emit declarations bare (e.g. inside @font-face), one
  // per line at this frame's depth. Rules precede declarations; statements
  // precede both.
  if (!selector) {
    segments.push(...rules);
    let pi = 0;
    const propLen = properties.length;
    while (pi < propLen) {
      segments.push(`${pad(indent)}${properties[pi++] as string};`);
    }
    return segments.join("\n");
  }
  segments.push(
    `${pad(indent)}${selector} {\n${pad(indent + 1)}${properties.join(";\n" + pad(indent + 1))};\n${pad(indent)}}`,
  );
  segments.push(...rules);
  return segments.join("\n");
}
