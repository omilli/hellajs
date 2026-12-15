import { isPlainObject } from "./internal/core";
import { process } from "./internal/emit";
import { registerText } from "./internal/injection";
import type { CSSObject, CSSOptions } from "./types";

/**
 * Creates CSS rules from JavaScript objects. Global only.
 *
 * Registers the generated rules on both platforms and returns an empty string.
 * On the client (DOM available) rules are injected into the CSSOM; on the
 * server the registration is state-only — collect the text with `cssText()`.
 * For scoped/hashed styles, use `style()`.
 * @param obj CSS object containing style properties and nested selectors
 * @param options Optional configuration. Provide `host` to create the `<style>` element in a shadow root or other parent node instead of `document.head`.
 * @returns Always returns empty string (for backward compatibility), on both platforms.
 * @throws {Error} When obj is not a plain object, when a property value is a function — use `vars()`
 * for reactive values, when a conditional at-rule body contains direct style declarations with no
 * selector in scope — nest selectors under the at-rule, or when the object contains top-level
 * declarations with no selector — nest them under a selector or at-rule.
 */
export function css(obj: CSSObject, options: CSSOptions = {}): string {
  if (!isPlainObject(obj))
    throw new Error(`[css] css: expected a CSS object, received ${String(obj)}`);

  const { host } = options;
  const cssText = process(obj, "", true);

  registerText(cssText, host);
  return "";
}
