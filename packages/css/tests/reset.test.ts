import { describe, expect, test, beforeEach } from "vite-plus/test";
import { resetTestState, getStylesheet, suppressConsoleEachTest } from "@utils/test-helpers.js";
import { css, cssText, removeCss, reset } from "@hellajs/css";
import { getCssSheet, withoutDocument } from "./helpers";

beforeEach(() => {
  resetTestState();
});

// happy-dom may reject vendor-prefixed preflight selectors at insertRule,
// which warns per rejection — capture instead of print.
suppressConsoleEachTest();

describe("reset", () => {
  test("registers the preflight rules as globals", () => {
    css(reset);

    const sheet = getStylesheet("hella-css");
    expect(sheet).toContain("box-sizing:border-box");
    expect(sheet).toContain("line-height:1.5");
    expect(sheet).toContain("list-style:none");
    expect(getCssSheet().cssRules.length).toBe(36);
  });

  test("emits the preflight as 36 top-level rules with exact text", () => {
    css(reset);
    const rules = cssText()
      .split("\n}\n")
      .map((rule, i, all) => (i < all.length - 1 ? `${rule}\n}` : rule));
    expect(rules).toHaveLength(36);
    expect(rules[0]).toBe(`*, ::after, ::before, ::backdrop, ::file-selector-button {
  box-sizing: border-box;
  margin: 0;
  padding: 0;
  border: 0 solid;
}`);
    expect(rules[5]).toBe(`a {
  color: inherit;
  -webkit-text-decoration: inherit;
  text-decoration: inherit;
}`);
    expect(rules[24])
      .toBe(`@supports (not (-webkit-appearance: -apple-pay-button)) or (contain-intrinsic-size: 1px) {
  ::placeholder {
    color: color-mix(in oklab, currentcolor 50%, transparent);
  }
}`);
  });

  test("registers server-side and returns an empty string", () => {
    const [returned, text] = withoutDocument((): [string, string] => [css(reset), cssText()]);

    expect(returned).toBe("");
    expect(text).toContain("box-sizing: border-box");
    expect(text).toContain("display: none !important");
  });

  test("removeCss drops the reset registration", () => {
    css(reset);

    removeCss(reset);
    expect(cssText()).toBe("");
  });

  test("repeat registrations dedup by text and refcount", () => {
    css(reset);
    css(reset);

    removeCss(reset);
    expect(cssText()).toContain("box-sizing: border-box");
    removeCss(reset);
    expect(cssText()).toBe("");
  });
});
