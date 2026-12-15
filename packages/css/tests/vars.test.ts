import { describe, expect, test, beforeEach, vi } from "vite-plus/test";
import { computed, flush, signal } from "@hellajs/core";
import { resetTestState, getStylesheet } from "@utils/test-helpers.js";
import { vars, resetVars } from "@hellajs/css";
import { getVarsSheet } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("vars", () => {
  test("returns the same result shape for structurally equal objects", () => {
    const vars1 = { colors: { primary: "red" } };
    const vars2 = { colors: { primary: "red" } };

    const result1 = vars(vars1);
    const result2 = vars(vars2);

    expect(result1).toEqual(result2);
    expect(result1.colors.primary).toBe("var(--colors-primary)");
  });

  test("flattens deeply nested objects to one var() leaf", () => {
    const result = vars({ theme: { colors: { primary: { light: "#ff6b6b" } } } });
    const keys = "theme.colors.primary.light".split(".");
    let current: Record<string, unknown> = result as Record<string, unknown>;
    for (const key of keys) {
      current = current[key] as Record<string, unknown>;
    }
    expect(current as unknown).toBe("var(--theme-colors-primary-light)");
  });

  test("resetVars clears CSS variables", () => {
    const result1 = vars({ colors: { primary: "purple", secondary: "green" } });
    flush();

    let varsText = getStylesheet("hella-vars");
    expect(varsText).toContain("--colors-primary:purple");
    expect(varsText).toContain("--colors-secondary:green");

    resetVars();
    flush();

    varsText = getStylesheet("hella-vars");
    expect(varsText).toBe("");

    const result2 = vars({ colors: { primary: "purple", secondary: "green" } });
    flush();
    varsText = getStylesheet("hella-vars");
    expect(varsText).toContain("--colors-primary:purple");
    expect(result2).not.toBe(result1);
  });

  test("static vars populate the result", () => {
    const varsObj = vars({
      colors: { primary: "red", secondary: "blue" },
      spacing: { small: "4px", large: "16px" },
    });

    expect(varsObj.colors.primary).toBe("var(--colors-primary)");
    expect(varsObj.colors.secondary).toBe("var(--colors-secondary)");
    expect(varsObj.spacing.small).toBe("var(--spacing-small)");
    expect(varsObj.spacing.large).toBe("var(--spacing-large)");
  });

  test("reactive vars track signal dependencies", () => {
    const primaryColor = signal("red");
    const secondaryColor = signal("blue");

    vars({
      colors: {
        primary: primaryColor,
        secondary: secondaryColor,
      },
    });

    flush();
    let varsText = getStylesheet("hella-vars");
    expect(varsText).toBe(":root{--colors-primary:red;--colors-secondary:blue}");

    primaryColor("green");
    secondaryColor("yellow");

    flush();
    varsText = getStylesheet("hella-vars");
    expect(varsText).toBe(":root{--colors-primary:green;--colors-secondary:yellow}");
  });

  test("reactive vars return populated result immediately", () => {
    const color = signal("red");

    const varsObj = vars({
      colors: {
        primary: color,
        secondary: () => "blue",
      },
    });

    expect(varsObj.colors.primary).toBe("var(--colors-primary)");
    expect(varsObj.colors.secondary).toBe("var(--colors-secondary)");
  });

  test("mixes static and reactive leaves in one vars object", () => {
    const dynamicColor = signal("purple");

    vars({
      colors: {
        primary: dynamicColor,
        secondary: "orange",
        accent: "pink",
      },
      spacing: "8px",
    });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      ":root{--colors-primary:purple;--colors-secondary:orange;--colors-accent:pink;--spacing:8px}",
    );

    dynamicColor("teal");
    flush();

    expect(getStylesheet("hella-vars")).toBe(
      ":root{--colors-primary:teal;--colors-secondary:orange;--colors-accent:pink;--spacing:8px}",
    );
  });

  test("nested reactive leaves update on signal writes", () => {
    const theme = signal("dark");
    const size = signal("large");

    const getThemeColor = () => (theme() === "dark" ? "#333" : "#fff");
    const getSize = () => (size() === "large" ? "20px" : "14px");

    vars({
      theme: {
        background: getThemeColor,
        text: () => (theme() === "dark" ? "#fff" : "#000"),
      },
      typography: {
        size: getSize,
      },
    });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-background:#333;--theme-text:#fff;--typography-size:20px}",
    );

    theme("light");
    size("small");

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-background:#fff;--theme-text:#000;--typography-size:14px}",
    );
  });

  test("resetVars clears reactive effects", () => {
    const color = signal("red");
    vars({ primary: color });

    flush();
    expect(getStylesheet("hella-vars")).toContain("red");

    resetVars();

    color("blue");
    flush();
    expect(getStylesheet("hella-vars")).toBe("");
  });

  test("computed leaves re-derive on dependency writes", () => {
    const baseColor = signal("ff0000");
    const opacity = signal(0.8);

    const rgba = computed(() => {
      const hex = baseColor();
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${opacity()})`;
    });

    vars({
      colors: {
        primary: rgba,
      },
    });

    flush();
    let varsText = getStylesheet("hella-vars");
    expect(varsText).toBe(":root{--colors-primary:rgba(255,0,0,0.8)}");

    opacity(0.5);
    flush();

    varsText = getStylesheet("hella-vars");
    expect(varsText).toBe(":root{--colors-primary:rgba(255,0,0,0.5)}");
  });

  test("multiple vars calls accumulate instead of overwriting", () => {
    const vars1 = vars({
      theme: {
        primary: "#ff0000",
        secondary: "#00ff00",
      },
    });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-primary:#ff0000;--theme-secondary:#00ff00}",
    );

    const vars2 = vars({
      spacing: {
        small: "8px",
        large: "16px",
      },
    });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-primary:#ff0000;--theme-secondary:#00ff00;--spacing-small:8px;--spacing-large:16px}",
    );

    expect(vars1.theme.primary).toBe("var(--theme-primary)");
    expect(vars2.spacing.small).toBe("var(--spacing-small)");
  });

  test("multiple reactive vars update independently", () => {
    const color1 = signal("red");
    const color2 = signal("blue");

    vars({
      theme: { primary: color1 },
    });

    vars({
      theme: { secondary: color2 },
    });

    flush();
    expect(getStylesheet("hella-vars")).toBe(":root{--theme-primary:red;--theme-secondary:blue}");

    color1("green");
    flush();

    expect(getStylesheet("hella-vars")).toBe(":root{--theme-primary:green;--theme-secondary:blue}");

    color2("yellow");
    flush();

    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-primary:green;--theme-secondary:yellow}",
    );

    color1("purple");
    color2("orange");

    flush();

    expect(getStylesheet("hella-vars")).toBe(
      ":root{--theme-primary:purple;--theme-secondary:orange}",
    );
  });

  test("resetVars stops the vars effect: later signal writes do not re-run it", () => {
    const color = signal("red");
    const tracker = vi.fn<() => string>(color);

    vars({
      theme: {
        color: tracker,
      },
    });

    flush();
    expect(tracker).toHaveBeenCalled();
    const initialCount = tracker.mock.calls.length;
    color("blue");
    flush();
    expect(tracker.mock.calls.length).toBeGreaterThan(initialCount);
    resetVars();
    const countAfterReset = tracker.mock.calls.length;
    color("green");
    flush();
    expect(tracker.mock.calls.length).toBe(countAfterReset);
  });

  test("empty object returns empty result", () => {
    const result = vars({});
    expect(Object.keys(result)).toHaveLength(0);
    flush();
    const varsText = getStylesheet("hella-vars");
    // An empty vars object still upserts the (empty) :root scope rule.
    expect(varsText).toBe(":root{}");
  });

  test("repeat vars call with the same object leaves the sheet untouched", () => {
    const theme = { color: "red" };
    vars(theme);
    const deleteRuleSpy = vi.spyOn(getVarsSheet(), "deleteRule");
    try {
      vars(theme);
      expect(deleteRuleSpy).not.toHaveBeenCalled();
      expect(getStylesheet("hella-vars")).toBe(":root{--color:red}");
    } finally {
      deleteRuleSpy.mockRestore();
    }
  });

  test.each([
    ["scoped", { scoped: ".dark" }],
    ["prefix", { prefix: "p" }],
    ["media", { media: "(min-width: 600px)" }],
    ["layer", { layer: "l" }],
  ])(
    "reactive vars re-registered with a differing %s option throw and write no rule",
    (option, options) => {
      const v = { c: signal("red") };
      vars(v);
      expect(() => vars(v, options), option).toThrow(
        "[css] vars: reactive vars object already registered with different options",
      );
      flush();
      expect(getStylesheet("hella-vars")).toBe(":root{--c:red}");
    },
  );

  describe("input validation", () => {
    test.each([null, undefined, "not-an-object"])("throws on non-object input", (invalid) => {
      // @ts-expect-error - testing invalid input
      expect(() => vars(invalid)).toThrow("[css] vars:");
    });
  });
});
