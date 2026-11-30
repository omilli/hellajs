import { describe, expect, test, beforeEach, afterEach } from "vite-plus/test";
import { resetTestState, suppressConsole } from "@utils/test-helpers.js";
import { style, removeStyle, cssText } from "@hellajs/css";

let sup: ReturnType<typeof suppressConsole>;

beforeEach(() => {
  resetTestState();
  // happy-dom rejects @layer insertRule, so every registration here triggers
  // the skip-with-warning path — capture instead of print.
  sup = suppressConsole();
});

afterEach(() => {
  sup.restore();
});

describe("style layer", () => {
  test("layer wraps the class rule text without changing the class name", () => {
    const obj = { color: "red" };
    const bare = style(obj);
    const layered = style(obj, { layer: "hella" });

    expect(layered).toBe(bare);
    expect(cssText()).toBe(
      `.${bare} {\n  color: red;\n}\n\n@layer hella {\n  .${bare} {\n    color: red;\n  }\n}`,
    );
  });

  test("a label and a layer in the options object apply both options", () => {
    const obj = { padding: "4px" };
    const labeled = style(obj, { label: "btn" });
    const layered = style(obj, { label: "btn", layer: "hella" });

    expect(layered).toBe(labeled);
    expect(cssText()).toBe(
      `.${labeled} {\n  padding: 4px;\n}\n\n@layer hella {\n  .${labeled} {\n    padding: 4px;\n  }\n}`,
    );
  });

  test("a positional label composes with a layer option", () => {
    const cls = style("card", { color: "red" }, { layer: "hella" });
    expect(cls).toMatch(/^card-[a-z]+$/);
    expect(cssText()).toBe(`@layer hella {\n  .${cls} {\n    color: red;\n  }\n}`);
  });

  test("removeStyle with the same options drops the layered registration", () => {
    const obj = { color: "red" };
    style(obj, { layer: "hella" });
    expect(cssText()).not.toBe("");

    removeStyle(obj, { layer: "hella" });
    expect(cssText()).toBe("");
  });
});
