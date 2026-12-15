/**
 * Manages <style> elements for CSSOM-based surgical rule updates.
 * Each id (e.g. "hella-css", "hella-vars") gets its own sheet; a per-call
 * `host` (e.g. a ShadowRoot) redirects that sheet into the host instead of
 * `document.head`.
 */

import { adoptedClaims, adoptElementRules, ruleIsBraced } from "./adoption";
import { hasDocument } from "./core";

/**
 * id attribute of the `<style>` element all css()/style() rules inject into.
 * @internal
 */
export const STYLE_ID = "hella-css";

/**
 * id attribute of the `<style>` element all vars() rules inject into.
 * @internal
 */
export const VARS_ID = "hella-vars";

/**
 * A registered rule: the CSSOM index of its latest insert in its sheet, plus
 * the authored text that produced it. `text` memoizes the authored rule so an
 * unchanged re-upsert returns before any CSSOM read — the platform's
 * re-serialized `cssText` never equals the authored text, so the comparison
 * stays authored-to-authored. `index` rebases in place with every shift of
 * the sheet.
 */
interface SheetRule {
  index: number;
  text: string;
}

/**
 * Rule registry: `${qid}:${key}` → the sheet rule. Spans both sheet ids and
 * every host (the qualified id keeps them apart). An entry dies with its
 * rule: removal, a platform-rejected insert, or the sheet's reset sweep.
 */
const indexMap = new Map<string, SheetRule>();
const sheets = new Map<string, CSSStyleSheet>();

/**
 * Stable serial per host node. Never reset: qualified registry keys derived
 * from it stay valid across resets, so a re-created hosted sheet reuses the
 * same key space instead of allocating new serials forever.
 */
const hostIds = new WeakMap<ParentNode, number>();
let hostCount = 0;

/**
 * @internal
 * Registry-key qualifier for a host: "" on the default document path (keys
 * stay byte-identical to the no-host form), `#n` per host node.
 */
export function hostQualifier(host?: ParentNode): string {
  if (!host) return "";
  let n = hostIds.get(host);
  if (n === undefined) {
    hostCount++;
    n = hostCount;
    hostIds.set(host, n);
  }
  return `#${n}`;
}

/**
 * Hosted sheets, one registry entry per id — a WeakMap keyed by host so a
 * discarded host drops its sheets. Each id keeps its own <style> per host
 * (mirroring the two-element document split) so css-rule and vars-rule
 * indexes never share a cssRules list. Never reset: the entry survives a
 * reset so the next hosted call reuses the host's (emptied) <style>.
 */
const hostSheets = new Map<string, WeakMap<ParentNode, CSSStyleSheet>>();

/**
 * Every hosted sheet created per id, held weakly — the enumerable companion
 * the WeakMap above lacks, so a reset clears each live sheet's rules while a
 * discarded host still collects (its dead ref is pruned on the next reset).
 * Entries outlive resets: a reused sheet is never re-created, so never
 * re-registered.
 */
const hostedSheets = new Map<string, Set<WeakRef<CSSStyleSheet>>>();

/**
 * Composite key qualifying a sheet id (and its indexMap entries) by host.
 */
function sheetKey(id: string, host?: ParentNode): string {
  return host ? `${id}${hostQualifier(host)}` : id;
}

/**
 * Returns or creates the CSSStyleSheet for the given style element id.
 * With a host, skips the id lookup entirely (id collisions across hosts are
 * fine — the created <style> carries no id) and creates one <style> per id
 * inside the host, cached weakly by host and registered per id for the
 * reset walk. On the default path, creation
 * enforces the canonical document order (`hella-css` before `hella-vars`,
 * regardless of first-write order) so the cascade matches cssText()'s
 * css-side-then-vars emission. A pre-existing element (SSR hydration) is
 * adopted once: delivered rules are claimed (upserts adopt them in place —
 * no duplicates), or drained when the delivery cannot be trusted to the
 * claim split.
 */
function getSheet(id: string, host?: ParentNode): CSSStyleSheet | undefined {
  if (!hasDocument()) return undefined;

  if (host) {
    let hostSheetMap = hostSheets.get(id);
    if (!hostSheetMap) {
      hostSheetMap = new WeakMap();
      hostSheets.set(id, hostSheetMap);
    }
    let hs = hostSheetMap.get(host);
    if (!hs) {
      const el = document.createElement("style");
      host.appendChild(el);
      hs = el.sheet as CSSStyleSheet;
      hostSheetMap.set(host, hs);
      // A disconnected host yields no sheet yet (`null`): nothing to register.
      if (hs) {
        let refs = hostedSheets.get(id);
        if (!refs) {
          refs = new Set();
          hostedSheets.set(id, refs);
        }
        refs.add(new WeakRef(hs));
      }
    }
    return hs;
  }

  let s = sheets.get(id);
  if (s) return s;

  let el = document.getElementById(id) as HTMLStyleElement | null;
  if (el) {
    adoptElementRules(el);
  } else {
    el = document.createElement("style");
    el.id = id;
    // hella-css slots before an existing hella-vars so cross-sheet cascade
    // order is first-write-independent and matches cssText()'s emission;
    // a null anchor (css registered first, or this is hella-vars) appends.
    const anchor = id === STYLE_ID ? document.getElementById(VARS_ID) : null;
    document.head.insertBefore(el, anchor ?? null);
  }
  s = el.sheet as CSSStyleSheet;
  sheets.set(id, s);
  return s;
}

/**
 * Builds a composite key from the id and rule key.
 */
function mapKey(id: string, key: string): string {
  return `${id}:${key}`;
}

/**
 * Decrements every indexMap entry of the given sheet above `removedIndex` —
 * a successful deleteRule shifts all later rules down one, so their stored
 * indexes must follow or the next deleteRule/upsert hits the wrong rule.
 * Unconsumed adoption claims rebase with them (a later upsert claims the
 * rule's post-shift index). Scoped by the qualified sheet key: indexMap
 * spans both sheet ids and all hosts.
 */
function rebaseIndexes(s: CSSStyleSheet, qid: string, removedIndex: number): void {
  const prefix = `${qid}:`;
  indexMap.forEach((rule, k) => {
    if (rule.index > removedIndex && k.startsWith(prefix)) rule.index--;
  });
  const claims = adoptedClaims.get(s);
  if (claims) {
    claims.forEach((v, k) => {
      if (v > removedIndex) claims.set(k, v - 1);
    });
  }
}

/**
 * Increments every indexMap entry of the given sheet at or above
 * `insertedIndex` — a mid-sheet insertRule shifts all later rules up one,
 * so their stored indexes must follow or the next deleteRule/upsert hits
 * the wrong rule. The mirror of rebaseIndexes' post-deleteRule decrement;
 * unconsumed adoption claims rebase with them. Scoped by the qualified
 * sheet key: indexMap spans both sheet ids and all hosts.
 */
function shiftIndexesUp(s: CSSStyleSheet, qid: string, insertedIndex: number): void {
  const prefix = `${qid}:`;
  indexMap.forEach((rule, k) => {
    if (rule.index >= insertedIndex && k.startsWith(prefix)) rule.index++;
  });
  const claims = adoptedClaims.get(s);
  if (claims) {
    claims.forEach((v, k) => {
      if (v >= insertedIndex) claims.set(k, v + 1);
    });
  }
}

/**
 * Insert position for a rule: block-less statements (@import, @charset)
 * land ahead of the first braced rule — the CSSOM rejects a statement placed
 * after any real rule (check-for-import-rule) — so they take the first braced
 * rule's index, or append when the sheet holds only statements. Braced rules
 * always append.
 */
function resolveInsertIndex(s: CSSStyleSheet, cssText: string): number {
  if (cssText.includes("{")) return s.cssRules.length;
  const len = s.cssRules.length;
  let i = 0;
  while (i < len) {
    if (ruleIsBraced(s, i)) return i;
    i++;
  }
  return len;
}

/**
 * @internal
 * Insert or replace a single rule by key.
 * Uses the index map to avoid unnecessary DOM operations: an unchanged
 * authored text returns before any CSSOM access. Block-less statement
 * segments insert ahead of the first braced rule (CSSOM statements must
 * precede all rules); a mid-sheet insert shifts later rules up, and their
 * stored indexes rebase to match.
 */
export function upsertRule(id: string, key: string, cssText: string, host?: ParentNode): void {
  const s = getSheet(id, host);
  if (!s) return;
  const qid = sheetKey(id, host);
  const ruleKey = mapKey(qid, key);
  const existing = indexMap.get(ruleKey);

  if (existing !== undefined) {
    if (existing.text === cssText) return;

    indexMap.delete(ruleKey);
    let shifted = false;
    try {
      s.deleteRule(existing.index);
      shifted = true;
    } catch {
      // Index already invalidated; the insertRule below will repopulate it.
    }
    try {
      s.insertRule(cssText, existing.index);
      indexMap.set(ruleKey, { index: existing.index, text: cssText });
    } catch {
      // Some CSS rule types may not be parseable by the platform (e.g. @layer in happy-dom);
      // the rule is skipped entirely — indexMap stays clean, no fallback path carries it.
      // A successful deleteRule above shifted later rules down and the rejected insert never
      // refilled the hole — rebase so remaining stored indexes match the sheet again.
      if (shifted) rebaseIndexes(s, qid, existing.index);
      console.warn(`[css] rule rejected by the platform and skipped: ${cssText}`);
    }
    return;
  }

  const claims = adoptedClaims.get(s);
  const claimed = claims?.get(cssText);
  if (claimed !== undefined) {
    // Claimed delivery: adopt the sheet's rule in place — no insert, no
    // churn. Consumed so a later removal re-registration inserts fresh.
    claims!.delete(cssText);
    indexMap.set(ruleKey, { index: claimed, text: cssText });
    return;
  }

  const index = resolveInsertIndex(s, cssText);
  try {
    // A mid-sheet insert (statement placed before braced rules) shifts every
    // later rule up one — stored indexes must follow. Computed before the
    // insert: appending shifts nothing.
    const shifts = index < s.cssRules.length;
    s.insertRule(cssText, index);
    if (shifts) shiftIndexesUp(s, qid, index);
    indexMap.set(ruleKey, { index, text: cssText });
  } catch {
    // skip — rule not supported by runtime; indexMap stays clean
    console.warn(`[css] rule rejected by the platform and skipped: ${cssText}`);
  }
}

/**
 * @internal
 * Remove a single rule by key.
 */
export function removeRule(id: string, key: string, host?: ParentNode): void {
  const s = getSheet(id, host);
  if (!s) return;
  const qid = sheetKey(id, host);
  const ruleKey = mapKey(qid, key);
  const existing = indexMap.get(ruleKey);
  if (existing === undefined) return;

  try {
    s.deleteRule(existing.index);
    rebaseIndexes(s, qid, existing.index);
  } catch {
    // Index already invalidated; the remove caller already handles cleanup.
  }
  indexMap.delete(ruleKey);
}

/**
 * @internal
 * Clear all rules and reset state for the given id.
 */
export function resetSheet(id: string): void {
  if (hasDocument()) {
    const el = document.getElementById(id) as HTMLStyleElement | null;
    if (el) {
      el.textContent = "";
      const s = el.sheet;
      if (s) {
        let i = s.cssRules.length;
        while (i--) s.deleteRule(i);
      }
    }

    // Hosted sheets: clear every live one bottom-up; a dead ref (host
    // discarded) is pruned. No try/catch — a lib-created hosted sheet holds
    // only rules the lib inserted, same as the document branch above.
    const refs = hostedSheets.get(id);
    if (refs) {
      refs.forEach((ref) => {
        const hs = ref.deref();
        if (!hs) {
          refs.delete(ref);
          return;
        }
        let i = hs.cssRules.length;
        while (i--) hs.deleteRule(i);
      });
    }
  }

  sheets.delete(id);
  // Adopted claims need no cleanup: they are keyed by the sheet object this
  // deletion drops, so the WeakMap entry garbage-collects with it.
  // The hostSheets entry stays: hosted sheets were cleared in place, so the
  // next hosted call reuses the host's <style>. Delete every qualified
  // indexMap entry for this id.
  const docPrefix = `${id}:`;
  const hostedPrefix = `${id}#`;
  const keys = Array.from(indexMap.keys());
  let i = 0;
  const len = keys.length;
  while (i < len) {
    const k = keys[i++] as string;
    if (k.startsWith(docPrefix) || k.startsWith(hostedPrefix)) indexMap.delete(k);
  }
}
