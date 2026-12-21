import { serializeProp, escapeHtml, isPrefixedProp } from "./serialize";
import {
  resolveValue,
  resolveAsync,
  resolveDeep,
  resolveAsyncDeep,
  isPromise,
  SYNC_PROMISE_WARN,
} from "./resolve";
import type { HeadOptions, MetaTag, LinkTag } from "../types";
import type { HellaNode } from "@hellajs/dom";

/**
 * Builds the HTML attribute string for a tag's attribute map. Each entry runs through
 * `serializeProp`, so falsy values are omitted, `true` renders bare, and strings are quoted
 * and escaped — the same rules `ssr` applies to element attributes.
 * @param attrs The attribute map (a `MetaTag`, `LinkTag`, or `ScriptTag`).
 * @param skip A key (or keys) to exclude from the output — keeps a script's `content` (and `src`, when inline `content` is set) out of its attributes.
 * @returns The concatenated attribute string, each entry leading with a space (empty when none).
 */
function buildAttrs(attrs: Record<string, unknown>, skip?: string | string[]): string {
  const keys = Object.keys(attrs);
  let i = 0;
  const len = keys.length;
  let out = "";
  while (i < len) {
    const key = keys[i]!;
    i++;
    if (key === skip) continue;
    if (Array.isArray(skip) && skip.indexOf(key) !== -1) continue;
    out += serializeProp(key, attrs[key]);
  }
  return out;
}

/**
 * Renders a sequence of void tags (`<meta>` / `<link>`) — one per entry, in order, with no closing tag.
 * @param tag The element name (`"meta"` or `"link"`).
 * @param tags The attribute maps to render.
 * @returns The concatenated void tags.
 */
function renderVoidTags(tag: string, tags: ReadonlyArray<MetaTag | LinkTag>): string {
  let out = "";
  let i = 0;
  const len = tags.length;
  while (i < len) {
    out += `<${tag}${buildAttrs(tags[i]! as Record<string, unknown>)}>`;
    i++;
  }
  return out;
}

/**
 * @internal
 * Renders a document `<head>` from its options — the single head builder shared by `doc` (string
 * document) and `doc` (streamed document), so both assemblers emit identical head HTML.
 * Fields emit in declaration order: `title`, `meta`, `links`, `styles`, `scripts`, then `raw`.
 * `title` text and attribute values run through the same `serializeProp`/`escapeHtml` rules the
 * stringifiers apply to element attributes; `styles` and `raw` pass through unchanged (already HTML).
 * @param head The head options to render (`undefined` renders an empty head).
 * @returns The concatenated head HTML (no `<head>` wrapper).
 */
export function buildHead(head: HeadOptions | undefined): string {
  if (head === undefined) return "";
  let headHtml = "";
  if (head.title !== undefined) {
    headHtml += `<title>${escapeHtml(head.title)}</title>`;
  }
  if (head.meta !== undefined) {
    headHtml += renderVoidTags("meta", head.meta);
  }
  if (head.links !== undefined) {
    headHtml += renderVoidTags("link", head.links);
  }
  if (head.styles !== undefined && head.styles.length > 0) {
    let css = "";
    let i = 0;
    const len = head.styles.length;
    while (i < len) {
      css += head.styles[i]!;
      i++;
    }
    headHtml += `<style>${css}</style>`;
  }
  if (head.scripts !== undefined) {
    let i = 0;
    const len = head.scripts.length;
    while (i < len) {
      const script = head.scripts[i]!;
      // inline content wins: drop `src` too — a `<script src=…>` ignores its body, so emitting both would silently suppress the inline script
      const scriptAttrs = buildAttrs(
        script,
        script.content !== undefined ? ["content", "src"] : "content",
      );
      headHtml +=
        script.content !== undefined
          ? `<script${scriptAttrs}>${script.content}</script>`
          : `<script${scriptAttrs}></script>`;
      i++;
    }
  }
  if (head.raw !== undefined) {
    headHtml += head.raw;
  }
  return headHtml;
}

/**
 * Collects the text of a `<title>`/`<style>` element's children for the sync hoist. Each child
 * deep-resolves; `null`/`undefined`/boolean children skip, strings and numbers append, and a nested
 * array recurses (a component wrapper or an array literal delivers `children` as an array). Any other
 * value is not text.
 * @param children The element's children.
 * @returns The concatenated text (`""` when none), or `undefined` when a child is not text — the tag stays in place.
 */
function collectHeadText(children: unknown[]): string | undefined {
  let text = "";
  let i = 0;
  const len = children.length;
  while (i < len) {
    // deep-resolve: the compiled JSX wrap delivers `{signal("x")}` as `() => signal("x")` —
    // one call surfaces the signal itself, and a stalled function would wrongly keep the
    // tag in place; the walker's child classification uses the deep resolver too.
    const resolved = resolveDeep(children[i]!);
    i++;
    if (resolved === null || resolved === undefined || typeof resolved === "boolean") continue;
    if (typeof resolved === "string" || typeof resolved === "number") {
      text += resolved;
      continue;
    }
    if (Array.isArray(resolved)) {
      const nested = collectHeadText(resolved);
      if (nested === undefined) return undefined;
      text += nested;
      continue;
    }
    return undefined;
  }
  return text;
}

/**
 * Async counterpart of `collectHeadText` — the shared async walker's awaited text collection: each
 * child deep-resolves through `resolveAsyncDeep` (see the sync collector's note), and a nested array
 * recurses awaited.
 * @param children The element's children.
 * @returns The concatenated text (`""` when none), or `undefined` when a child is not text — the tag stays in place.
 */
async function collectHeadTextAsync(children: unknown[]): Promise<string | undefined> {
  let text = "";
  let i = 0;
  const len = children.length;
  while (i < len) {
    const resolved = await resolveAsyncDeep(children[i]!);
    i++;
    if (resolved === null || resolved === undefined || typeof resolved === "boolean") continue;
    if (typeof resolved === "string" || typeof resolved === "number") {
      text += resolved;
      continue;
    }
    if (Array.isArray(resolved)) {
      const nested = await collectHeadTextAsync(resolved);
      if (nested === undefined) return undefined;
      text += nested;
      continue;
    }
    return undefined;
  }
  return text;
}

/**
 * @internal
 * Hoist pass for the sync walk — attempts to collect a head-eligible element (`<title>`/`<meta>`/
 * `<link>`/`<style>`) into the `{ head }` collection instead of emitting it.
 * Props resolve via `resolveValue` and children deep-resolve via `resolveDeep` (current value — a Promise
 * stringifies, as everywhere under the sync walk). Only text children hoist for `<title>`/`<style>`; any
 * other child (an element, raw HTML) leaves the tag rendered in place. Missing collection arrays are created
 * on first push, so a hand-written collection works too.
 * @param node The element the walk encountered.
 * @param head The head collection (from `ssr.head()`).
 * @returns True when the node was hoisted (the walker omits it from the body); false when it stays in place.
 */
export function hoistHead(node: HellaNode, head: HeadOptions): boolean {
  // Parity invariant: `hoistHead` (sync) and `hoistHeadAsync` (async) classify and collect identically —
  // the pair mirrors `walkChild`/`walkChildGen`.
  // Only the resolvers differ (resolveValue/resolveDeep vs awaited resolveAsync/resolveAsyncDeep).
  const tag = node.tag as string;
  if (tag === "meta" || tag === "link") {
    const attrs: Record<string, string> = {};
    const props = node.props as Record<string, unknown> | undefined;
    if (props !== undefined) {
      const keys = Object.keys(props);
      let i = 0;
      const len = keys.length;
      while (i < len) {
        const key = keys[i]!;
        i++;
        if (isPrefixedProp(key) || key === "key") continue; // dom-routed prefixes and reconciliation metadata never reach the collection — parity with the element walkers' props loops
        const value = resolveValue(props[key]);
        if (isPromise(value)) console.warn(SYNC_PROMISE_WARN); // sync hoist cannot await — parity with ssrImpl's props loop
        if (value !== false && value !== null && value !== undefined) attrs[key] = `${value}`; // falsy dropped — buildHead's buildAttrs omits these
      }
    }
    if (tag === "meta") (head.meta ??= []).push(attrs);
    else (head.links ??= []).push(attrs);
    return true;
  }
  if (tag !== "title" && tag !== "style") return false;
  // undefined children hoist as empty text; a non-text child (the collector returns undefined) leaves the tag in place
  const text = node.children === undefined ? "" : collectHeadText(node.children);
  if (text === undefined) return false;
  if (tag === "title") head.title = text; // last title wins
  else (head.styles ??= []).push(text); // CSS text, raw — buildHead emits styles unescaped
  return true;
}

/**
 * @internal
 * Hoist pass for the shared async walker — the awaited pair of `hoistHead`:
 * props resolve via `resolveAsync` and children deep-resolve via `resolveAsyncDeep` (a Promise value is awaited,
 * then stringified). Collection rules are identical.
 * @param node The element the walk encountered.
 * @param head The head collection (from `ssr.head()`).
 * @returns A Promise resolving true when the node was hoisted (the walker omits it from the body); false when it stays in place.
 */
export async function hoistHeadAsync(node: HellaNode, head: HeadOptions): Promise<boolean> {
  const tag = node.tag as string;
  if (tag === "meta" || tag === "link") {
    const attrs: Record<string, string> = {};
    const props = node.props as Record<string, unknown> | undefined;
    if (props !== undefined) {
      const keys = Object.keys(props);
      let i = 0;
      const len = keys.length;
      while (i < len) {
        const key = keys[i]!;
        i++;
        if (isPrefixedProp(key) || key === "key") continue;
        const value = await resolveAsync(props[key]);
        if (value !== false && value !== null && value !== undefined) attrs[key] = `${value}`; // falsy dropped — buildHead's buildAttrs omits these
      }
    }
    if (tag === "meta") (head.meta ??= []).push(attrs);
    else (head.links ??= []).push(attrs);
    return true;
  }
  if (tag !== "title" && tag !== "style") return false;
  const text = node.children === undefined ? "" : await collectHeadTextAsync(node.children); // parity with the sync hoist's collection
  if (text === undefined) return false;
  if (tag === "title") head.title = text; // last title wins
  else (head.styles ??= []).push(text); // CSS text, raw — buildHead emits styles unescaped
  return true;
}
