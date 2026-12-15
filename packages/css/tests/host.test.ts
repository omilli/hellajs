import { describe, expect, test, beforeEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { resetTestState, getStylesheet, getHostStylesheet } from "@utils/test-helpers.js";
import {
  css,
  removeCss,
  resetCss,
  style,
  removeStyle,
  vars,
  resetVars,
  removeVars,
} from "@hellajs/css";
import { createShadowHost } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("host option", () => {
  test("css with host creates the style element inside the host, not the document head", () => {
    const shadowRoot = createShadowHost();

    css({ body: { margin: "0" }, "*": { boxSizing: "border-box" } }, { host: shadowRoot });

    expect(shadowRoot.querySelectorAll("style").length).toBe(1);
    expect(getHostStylesheet(shadowRoot)).toBe("body{margin:0px}*{box-sizing:border-box}");
    expect(document.getElementById("hella-css")).toBeNull();
  });

  test("same text in two hosts styles both with independent reference counts", () => {
    const first = createShadowHost();
    const second = createShadowHost();
    const styles = { body: { margin: "0" } };

    css(styles, { host: first });
    css(styles, { host: second });

    expect(getHostStylesheet(first)).toBe("body{margin:0px}");
    expect(getHostStylesheet(second)).toBe("body{margin:0px}");

    removeCss(styles, { host: first });

    expect(getHostStylesheet(first)).toBe("");
    expect(getHostStylesheet(second)).toBe("body{margin:0px}");
  });

  test("removeCss with host removes from that host's sheet at zero refs", () => {
    const shadowRoot = createShadowHost();
    const styles = { body: { margin: "0" } };

    css(styles, { host: shadowRoot });
    css(styles, { host: shadowRoot });
    removeCss(styles, { host: shadowRoot });
    expect(getHostStylesheet(shadowRoot)).toBe("body{margin:0px}");

    removeCss(styles, { host: shadowRoot });
    expect(getHostStylesheet(shadowRoot)).toBe("");
  });

  test("removing a multi-rule hosted text leaves later removals in the same host exact", () => {
    const shadowRoot = createShadowHost();
    const twoRules = { body: { margin: "0" }, "*": { boxSizing: "border-box" } };
    const oneRule = { h1: { color: "green" } };

    css(twoRules, { host: shadowRoot });
    css(oneRule, { host: shadowRoot });

    removeCss(twoRules, { host: shadowRoot });
    expect(getHostStylesheet(shadowRoot)).toBe("h1{color:green}");

    removeCss(oneRule, { host: shadowRoot });
    expect(getHostStylesheet(shadowRoot)).toBe("");
  });

  test("vars with host writes into the host style element under the default :root scope", () => {
    const host = createShadowHost();
    vars({ a: 1 }, { host });
    expect(getHostStylesheet(host)).toBe(":root{--a:1}");
  });

  test("vars with host and a :host scope writes the :host rule", () => {
    const host = createShadowHost();
    vars({ a: 1 }, { host, scoped: ":host" });
    expect(getHostStylesheet(host)).toBe(":host{--a:1}");
  });

  test("default path without host lands in the document head unchanged", () => {
    css({ body: { margin: "0" } });
    vars({ a: 1 });

    expect(getStylesheet("hella-css")).toBe("body{margin:0px}");
    expect(getStylesheet("hella-vars")).toBe(":root{--a:1}");
  });

  test("resetCss after hosted injection clears the default sheet without throwing", () => {
    const shadowRoot = createShadowHost();
    css({ body: { margin: "0" } }, { host: shadowRoot });
    css({ h1: { color: "blue" } });

    resetCss();

    expect(getStylesheet("hella-css")).toBe("");
  });

  test("resetCss clears hosted rules and reuses the host's style element", () => {
    const shadowRoot = createShadowHost();
    const styles = { body: { margin: "0" } };
    css(styles, { host: shadowRoot });

    resetCss();

    expect(getHostStylesheet(shadowRoot)).toBe("");

    css(styles, { host: shadowRoot });
    expect(shadowRoot.querySelectorAll("style").length).toBe(1);
    expect(getHostStylesheet(shadowRoot)).toBe("body{margin:0px}");
  });

  test("removeStyle with host drops the rule after a reset", () => {
    const shadowRoot = createShadowHost();
    const obj = { color: "red" };
    style(obj, { host: shadowRoot });
    resetCss();
    style(obj, { host: shadowRoot });

    removeStyle(obj, { host: shadowRoot });

    expect(getHostStylesheet(shadowRoot)).toBe("");
    expect(shadowRoot.querySelectorAll("style").length).toBe(1);
  });

  test("removeVars with host drops the declarations after resetVars", () => {
    const shadowRoot = createShadowHost();
    const theme = { color: "red" };
    vars(theme, { host: shadowRoot });
    resetVars();
    vars(theme, { host: shadowRoot });

    removeVars(theme, { host: shadowRoot });

    expect(getHostStylesheet(shadowRoot)).toBe("");
    expect(shadowRoot.querySelectorAll("style").length).toBe(1);
  });

  test("reactive vars object re-registered with a different host throws", () => {
    const first = createShadowHost();
    const second = createShadowHost();
    const varsObj = { color: () => "red" };

    vars(varsObj, { host: first });

    expect(() => vars(varsObj, { host: second })).toThrow(
      "[css] vars: reactive vars object already registered with different options",
    );
    flush();
    expect(getHostStylesheet(first)).toBe(":root{--color:red}");
    expect(getHostStylesheet(second)).toBe("");
  });
});
