// Shared css test helpers.

/**
 * Creates a fresh shadow root host attached to the document body.
 */
export function createShadowHost(): ShadowRoot {
  const el = document.createElement("shadow-host");
  document.body.appendChild(el);
  return el.attachShadow({ mode: "open" });
}

/**
 * The live `hella-css` sheet, for asserting rule counts against the CSSOM.
 */
export function getCssSheet(): CSSStyleSheet {
  return (document.getElementById("hella-css") as HTMLStyleElement).sheet as CSSStyleSheet;
}

/**
 * The live `hella-vars` sheet, for asserting rule counts against the CSSOM.
 */
export function getVarsSheet(): CSSStyleSheet {
  return (document.getElementById("hella-vars") as HTMLStyleElement).sheet as CSSStyleSheet;
}

/**
 * Runs `fn` with `globalThis.document` undefined — the server-registration
 * path — and restores the global before returning, so a throwing call cannot
 * leak the patch into sibling files. Assert on the returned value after the
 * call, never inside `fn`.
 */
export function withoutDocument<T>(fn: () => T): T {
  const g = globalThis as unknown as Record<string, unknown>;
  const saved = g.document;
  g.document = undefined;
  try {
    return fn();
  } finally {
    g.document = saved;
  }
}
