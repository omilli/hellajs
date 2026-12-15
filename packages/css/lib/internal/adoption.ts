import { splitTopLevelRules } from "./parse";

/**
 * Style elements already adopted from SSR delivery. Adoption runs once per
 * element: delivered rules are claimed into the registration state (or, when
 * the delivery cannot be trusted, drained) so hydration never duplicates what
 * the server shipped.
 */
const adoptedElements = new WeakSet<HTMLStyleElement>();

/**
 * @internal
 * Claimed rule texts per adopted sheet: raw rule text → the sheet index the
 * delivered text placed it at. upsertRule's miss path consults the map before
 * inserting, consumes the hit, and adopts the delivered rule in place — no
 * duplicate, no churn. Entries rebase with the sheet's indexes; unconsumed
 * entries die with the sheet (WeakMap).
 */
export const adoptedClaims = new WeakMap<CSSStyleSheet, Map<string, number>>();

/**
 * Parse-probe sheet for adoption: replays delivered segments where writing
 * the live sheet would duplicate rules. Constructable stylesheets where the
 * platform has them; otherwise a style element in an inert document (never
 * rendered). Undefined when neither is available — adoption then drains.
 */
function createProbeSheet(): CSSStyleSheet | undefined {
  try {
    return new CSSStyleSheet();
  } catch {
    try {
      const doc = document.implementation.createHTMLDocument("");
      const el = doc.createElement("style");
      doc.body.appendChild(el);
      return el.sheet as CSSStyleSheet;
    } catch {
      return undefined;
    }
  }
}

/**
 * @internal
 * Adopts a pre-existing (SSR-emitted) style element's rules, once per element.
 * The delivered text splits on blank lines into registrations, each through
 * the same quote-aware top-level splitter registration uses, so a matching
 * client registration byte-equals its segment — both sides come from the same
 * deterministic composer, no CSSOM round-trip. Each segment then replays into
 * a parse-probe sheet: a segment the platform rejected when it parsed the
 * delivered text (a vendor-prefixed selector, a dropped statement) rejects
 * here too, so accepted segments align one-to-one with the sheet's rules no
 * matter what the platform dropped. When the accepted count equals the parsed
 * rule count, every accepted segment is seeded as a claim at its probe index
 * and nothing is deleted: a miss-path upsert adopts its delivered rule in
 * place instead of inserting a duplicate (no flash window). Otherwise the
 * text cannot be aligned with the sheet (a quoted blank line mis-splits a
 * rule into pieces that both reject; no probe sheet is available) and the
 * drain runs: bottom-up deleteRule of braced rules, statements stay — the
 * client never re-emits them (a leading cascade layer-order statement is
 * exactly what keeps `hella` declared after the linked stylesheet's layers
 * once hydration re-inserts its `@layer` blocks; draining it re-declares
 * `hella` first and hands the cascade back to preflight). Bottom-up
 * deleteRule; a rule the platform rejects (exotic types, e.g. @layer in
 * happy-dom) stays rather than aborting the drain — client registrations
 * still repopulate around it.
 */
export function adoptElementRules(el: HTMLStyleElement): void {
  if (adoptedElements.has(el)) return;
  adoptedElements.add(el);
  const s = el.sheet as CSSStyleSheet | null;
  if (!s) return;
  const chunks = (el.textContent ?? "").split("\n\n");
  const segments: string[] = [];
  let ci = 0;
  while (ci < chunks.length) {
    const rules = splitTopLevelRules(chunks[ci++]!);
    let ri = 0;
    while (ri < rules.length) segments.push(rules[ri++]!);
  }
  const probe = createProbeSheet();
  const claims = new Map<string, number>();
  let accepted = 0;
  let i = 0;
  const len = segments.length;
  while (probe && i < len) {
    try {
      probe.insertRule(segments[i]!, accepted);
      claims.set(segments[i]!, accepted);
      accepted++;
    } catch {
      // Platform-rejected segment: the live parse dropped it too — seed no
      // claim and shift no index for it.
    }
    i++;
  }
  if (probe && accepted === s.cssRules.length) {
    adoptedClaims.set(s, claims);
    return;
  }
  i = s.cssRules.length;
  while (i--) {
    if (!ruleIsBraced(s, i)) continue;
    try {
      s.deleteRule(i);
    } catch {
      // Undeleteable rule — skip; repopulation does not depend on it.
    }
  }
}

/**
 * @internal
 * Whether the rule at `index` is braced (a real rule) versus a block-less
 * statement (`@import`, `@charset`, a layer-order `@layer a, b;`). cssText
 * access throws on a rule the platform has invalidated; such a rule counts
 * as braced — the placement-safe side for inserts and the drained side for
 * adoption.
 */
export function ruleIsBraced(s: CSSStyleSheet, index: number): boolean {
  try {
    return s.cssRules[index]!.cssText.includes("{");
  } catch {
    return true;
  }
}
