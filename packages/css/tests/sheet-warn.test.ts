import { describe, expect, test, beforeEach, afterEach, vi } from "vite-plus/test";
import { resetTestState, getStylesheet } from "@utils/test-helpers.js";
import { css, removeCss } from "@hellajs/css";
import { getCssSheet } from "./helpers";

let originalWarn: typeof console.warn;
let warn: ReturnType<typeof vi.fn<(message: string) => void>>;

beforeEach(() => {
  resetTestState();
  originalWarn = console.warn;
  warn = vi.fn(() => {});
  console.warn = warn as unknown as typeof console.warn;
});

afterEach(() => {
  console.warn = originalWarn;
});

describe("css platform-rejected rules", () => {
  test("warns when insertRule rejects a rule", () => {
    css({ "@layer base": { body: { margin: 0 } } });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      "[css] rule rejected by the platform and skipped: @layer base {\n  body {\n    margin: 0px;\n  }\n}",
    );
  });

  test("does not warn when insertRule accepts a rule", () => {
    css({ body: { margin: 0 } });
    expect(warn).not.toHaveBeenCalled();
  });

  test("inserts every segment of a multi-rule pretty registration without warning", () => {
    // Pretty emission separates sibling rules with a newline, so every
    // segment after the first reaches insertRule with a leading newline —
    // accepted text must never hit the rejection warn path.
    css({ nav: { display: "flex", a: { color: "blue" }, "a:hover": { color: "red" } } });
    expect(warn).not.toHaveBeenCalled();
    expect(getCssSheet().cssRules.length).toBe(3);
  });

  test("does not warn when removing a rejected rule", () => {
    css({ "@layer base": { body: { margin: 0 } } });
    warn.mockClear();
    removeCss({ "@layer base": { body: { margin: 0 } } });
    expect(warn).not.toHaveBeenCalled();
  });

  test("a rejected insert leaves no stale slot: the next rule lands at its exact index", () => {
    // happy-dom rejects @layer, so insertRule will throw.
    // The phantom entry bug would cause a subsequent supported rule to
    // be injected at a stale index, corrupting the sheet.
    css({ "@layer base": { h1: { fontSize: "2rem" } } });
    css({ body: { margin: "0" } });
    const sheet = getCssSheet();
    expect(sheet.cssRules.length).toBe(1);
    expect(sheet.cssRules[0]!.cssText).toContain("body");
    // @layer is rejected by happy-dom, so it is absent from the CSSOM —
    // the failed insert is the premise of this test.
    const content = getStylesheet("hella-css");
    expect(content).not.toContain("@layer");
    expect(content).toContain("body");
  });

  test("a rejected statement insert leaves no stale slot: the next rule lands at its exact index", () => {
    // happy-dom rejects every block-less statement form, so the @import insert
    // fails; the phantom indexMap entry would push a later rule to a stale
    // index — the same corruption shape pinned for @layer above.
    css({ "@import": 'url("x.css")' });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      '[css] rule rejected by the platform and skipped: @import url("x.css");',
    );
    css({ body: { margin: "0" } });
    const sheet = getCssSheet();
    expect(sheet.cssRules.length).toBe(1);
    expect(sheet.cssRules[0]!.cssText).toContain("body");
    const content = getStylesheet("hella-css");
    expect(content).not.toContain("@import");
    expect(content).toContain("body");
  });

  test("re-injecting a failed rule key does not corrupt existing rules", () => {
    // First injection fails (happy-dom rejects @layer).
    css({ "@layer base": { h1: { fontSize: "2rem" } } });
    // Supported rule lands fine.
    css({ body: { margin: "0" } });
    // Re-inject same @layer key with different text — exercises existing-key path.
    css({ "@layer base": { h1: { color: "red" } } });
    const sheet = getCssSheet();
    expect(sheet.cssRules.length).toBe(1);
    expect(sheet.cssRules[0]!.cssText).toContain("body");
  });
});
