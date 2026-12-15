import { isObject } from "./core";
import { process, wrapBlock } from "./emit";
import type { StyleObject } from "../types";

/**
 * @internal
 * Stringifies an object for hashing.
 */
export function stringify(obj: unknown): string {
  if (!isObject(obj)) return String(obj);

  const keys = Object.keys(obj).sort();
  const pairs = [];
  let i = 0;
  const len = keys.length;
  while (i < len) {
    pairs.push(`${keys[i]}:${stringify((obj as Record<string, unknown>)[keys[i] as string])}`);
    i++;
  }
  return `{${pairs.join(",")}}`;
}

/**
 * @internal
 * Computes a DJB2 hash from a string, re-encoded as bijective base-26:
 * the output is always one or more `[a-z]` letters — a valid CSS identifier
 * on its own — and the encoding is injective on the unsigned 32-bit domain,
 * so distinct hashes never collide on a class name.
 */
export function hash(str: string): string {
  let h = 5381;
  let i = str.length;
  while (i) h = (h * 33) ^ str.charCodeAt(--i);
  let n = h >>> 0;
  let s = "";
  do {
    s = String.fromCharCode(97 + (n % 26)) + s;
    n = Math.floor(n / 26);
  } while (n);
  return s;
}

/**
 * Derives the deterministic scoped class name for a style object:
 * `{label}-{hash}` with a label, a bare letter-only `{hash}` without. The hash covers the
 * object only — never the label or the emitted text — so the same object with
 * different labels yields distinct classes sharing identical rule bodies, and
 * the name never depends on the selector it will be embedded in. Labels are
 * sanitized to [a-zA-Z0-9-] (invalid characters become `-`, leading/trailing
 * hyphens trimmed); a label empty after sanitization is treated as absent.
 * @param obj Style object the hash is computed over
 * @param label Optional label prefixed to the hash
 * @returns The scoped class name
 */
function scopedClassName(obj: StyleObject, label?: string): string {
  const sanitized = label ? label.replace(/[^a-zA-Z0-9-]/g, "-").replace(/^-+|-+$/g, "") : "";
  return `${sanitized}${sanitized ? "-" : ""}${hash(stringify(obj))}`;
}

/**
 * Derivation options accepted by `scopedRule`. `host` is part of the options object so
 * callers forward their full resolved options in one argument; it does not
 * participate in derivation — sheet placement happens at registration.
 */
interface ScopedRuleOptions {
  /** Label prefixed to the hash. */
  label?: string;
  /** Media condition interpolated verbatim — wraps the whole rule text as `@media {q}{ … }`. */
  media?: string;
  /** Cascade layer name interpolated verbatim — wraps the whole rule text (outermost of `media`) as `@layer {name}{ … }`. */
  layer?: string;
  /** Registration host; ignored by derivation (see interface doc). */
  host?: ParentNode;
}

/**
 * @internal
 * The result of a scoped-rule derivation: the class name and the emitted
 * rule text (the registration identity).
 */
export interface ScopedRule {
  cls: string;
  cssText: string;
}

/**
 * @internal
 * Derives the deterministic scoped class and rule text for a style object —
 * no registration, no DOM. `scopedClassName` produces the class, `process`
 * emits the rules under `.{cls}`, a `media` condition wraps the whole text
 * in the at-rule (`@media {q}{ … }`), and a `layer` name wraps that
 * outermost (`@layer {name}{ … }`). Shared by `style()` (via
 * `resolveStyle`) and `cva()` — the same object, label, media, and layer
 * always derive the same pair, which is what lets `removeStyle()` locate
 * what either API registered.
 * @param obj Style object to scope under the generated class
 * @param options Optional derivation options — `label`, `media`, `layer`, `host`
 * @returns The scoped class name and its emitted rule text
 */
export function scopedRule(obj: StyleObject, options: ScopedRuleOptions = {}): ScopedRule {
  const cls = scopedClassName(obj, options.label);
  // Wraps nest outward (media inside layer), so the base rules start one level
  // deeper per wrapper already applied.
  const baseIndent = (options.media ? 1 : 0) + (options.layer ? 1 : 0);
  const text = process(obj, `.${cls}`, false, baseIndent);
  const mediaText = options.media
    ? wrapBlock(`@media ${options.media}`, text, options.layer ? 1 : 0)
    : text;
  return {
    cls,
    cssText: options.layer ? wrapBlock(`@layer ${options.layer}`, mediaText) : mediaText,
  };
}
