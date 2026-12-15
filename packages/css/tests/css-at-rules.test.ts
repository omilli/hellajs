import { describe, expect, test, beforeEach } from "vite-plus/test";
import { resetTestState, getStylesheet, suppressConsoleEachTest } from "@utils/test-helpers.js";
import { css, cssText, removeCss } from "@hellajs/css";
import { withoutDocument } from "./helpers";

beforeEach(() => {
  resetTestState();
});

// happy-dom rejects @layer/@starting-style insertRule, so several tests in this
// file trigger the skip-with-warning path — capture instead of print.
suppressConsoleEachTest();

describe("css at-rules", () => {
  test("media query inherits nested selectors", () => {
    css({
      "@media (prefers-color-scheme: dark)": {
        ":root": {
          "--theme-bg": "black",
          "--theme-color": "white",
        },
      },
    });
    expect(getStylesheet("hella-css")).toBe(
      "@media (prefers-color-scheme:dark){:root{--theme-bg:black;--theme-color:white}}",
    );
  });

  test("@keyframes from/to steps register as 0% and 100%", () => {
    css({
      "@keyframes spin": {
        from: { transform: "rotate(0deg)" },
        to: { transform: "rotate(360deg)" },
      },
    });
    expect(getStylesheet("hella-css")).toBe(
      "@keyframes spin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}",
    );
  });

  test("@keyframes registers every percentage stop", () => {
    css({
      "@keyframes fadeIn": {
        "0%": { opacity: "0" },
        "50%": { opacity: "0.5" },
        "100%": { opacity: "1" },
      },
    });
    expect(getStylesheet("hella-css")).toBe(
      "@keyframes fadeIn{0%{opacity:0}50%{opacity:0.5}100%{opacity:1}}",
    );
  });

  test("@font-face emits bare declarations without a selector", () => {
    css({
      "@font-face": {
        fontFamily: '"Inter"',
        src: 'url("/fonts/inter.woff2") format("woff2")',
        fontWeight: "400",
        fontStyle: "normal",
      },
    });
    expect(cssText()).toBe(
      '@font-face {\n  font-family: "Inter";\n  src: url("/fonts/inter.woff2") format("woff2");\n  font-weight: 400;\n  font-style: normal;\n}',
    );
    expect(getStylesheet("hella-css")).toBe(
      '@font-face{font-family:Inter;src:url("/fonts/inter.woff2") format("woff2");font-weight:400;font-style:normal}',
    );
  });

  test("@container wraps nested selectors in the at-rule", () => {
    css({
      "@container (min-width: 400px)": {
        ".card": {
          fontSize: "1.25rem",
        },
      },
    });
    expect(cssText()).toBe(
      "@container (min-width: 400px) {\n  .card {\n    font-size: 1.25rem;\n  }\n}",
    );
    expect(getStylesheet("hella-css")).toBe(
      "@container (min-width:400px){.card{font-size:1.25rem}}",
    );
  });

  test("@supports wraps nested selectors in the at-rule", () => {
    css({
      "@supports (display: grid)": {
        ".container": { display: "grid" },
      },
    });
    expect(getStylesheet("hella-css")).toBe("@supports (display:grid){.container{display:grid}}");
  });

  test("@layer emits the rule text; happy-dom rejects the insert", () => {
    const layer = {
      "@layer base": {
        h1: { fontSize: "2rem" },
        p: { lineHeight: "1.5" },
      },
    };
    // happy-dom rejects @layer insertRule (the premise of the phantom-index
    // regression pair in sheet-warn.test.ts), so composition is asserted via
    // the server text return (same process() derivation).
    css(layer);
    expect(getStylesheet("hella-css")).toBe("");

    const serverText = withoutDocument(() => {
      css(layer);
      return cssText();
    });
    expect(serverText).toBe(
      "@layer base {\n  h1 {\n    font-size: 2rem;\n  }\n  p {\n    line-height: 1.5;\n  }\n}",
    );
  });

  test("@import statement emits the exact block-less form", () => {
    const statement = { "@import": 'url("x.css")' };
    // happy-dom rejects every block-less statement insert (same divergence
    // family as @layer above), so the composition is asserted via the server
    // text return (same process() derivation).
    const [result, serverText] = withoutDocument((): [string, string] => {
      const result = css(statement);
      return [result, cssText()];
    });
    expect(result).toBe("");
    expect(serverText).toBe('@import url("x.css");');
  });

  test("statement segments lead the emitted text regardless of key order", () => {
    const statementLast = { body: { margin: 0 }, "@import": 'url("x.css")' };
    const serverText = withoutDocument(() => {
      css(statementLast);
      return cssText();
    });
    expect(serverText).toBe('@import url("x.css");\nbody {\n  margin: 0px;\n}');
  });

  test("a top-level @media rule coexists with sibling plain rules", () => {
    css({
      "@media (max-width: 768px)": { ".card": { padding: "0.75rem" } },
      ".card": { padding: "1rem" },
    });
    expect(getStylesheet("hella-css")).toBe(
      "@media (max-width:768px){.card{padding:0.75rem}}.card{padding:1rem}",
    );
  });

  describe("selector-less conditional at-rule bodies", () => {
    test.each([
      "@media (min-width: 1px)",
      "@container (min-width: 400px)",
      "@supports (display: grid)",
      "@starting-style",
    ])("%s with direct declarations throws in a global call", (atRule) => {
      expect(() => css({ [atRule]: { color: "red" } })).toThrow(
        `[css] conditional at-rule "${atRule}" contains declarations with no selector — nest selectors under the at-rule`,
      );
    });

    test("removeCss throws for the same shape", () => {
      expect(() => removeCss({ "@media (min-width: 1px)": { color: "red" } })).toThrow(
        '[css] conditional at-rule "@media (min-width: 1px)" contains declarations with no selector',
      );
    });

    test("null-only body does not throw (nulls are skipped)", () => {
      expect(() =>
        css({ "@media (min-width: 1px)": { color: null as unknown as undefined } }),
      ).not.toThrow();
      expect(getStylesheet("hella-css")).toBe("@media (min-width:1px){}");
    });

    test("conditional at-rule nested under a plain selector inherits it", () => {
      css({ "div.card": { "@media (min-width: 1px)": { color: "red" } } });
      expect(getStylesheet("hella-css")).toBe("@media (min-width:1px){div.card{color:red}}");
    });
  });
});
