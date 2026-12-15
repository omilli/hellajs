import { describe, expect, test, beforeEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { resetTestState, getStylesheet } from "@utils/test-helpers.js";
import { vars } from "@hellajs/css";

beforeEach(() => {
  resetTestState();
});

describe("vars flatten", () => {
  test("a nested function leaf resolves to its value in the sheet", () => {
    const varsObj = vars({
      theme: {
        color: () => "blue",
      },
    });
    flush();
    expect(varsObj.theme.color).toBe("var(--theme-color)");
    expect(getStylesheet("hella-vars")).toBe(":root{--theme-color:blue}");
  });

  test("resolves function leaves deep in the tree alongside static values", () => {
    const varsObj = vars({
      a: {
        b: {
          c: "static",
          d: () => "dynamic",
        },
      },
    });
    expect(varsObj.a.b.c).toBe("var(--a-b-c)");
    expect(varsObj.a.b.d).toBe("var(--a-b-d)");
    flush();
    expect(getStylesheet("hella-vars")).toBe(":root{--a-b-c:static;--a-b-d:dynamic}");
  });

  test("static nested object flattens with dot-to-hyphen keys", () => {
    vars({ a: { b: 1 } });
    expect(getStylesheet("hella-vars")).toBe(":root{--a-b:1}");
  });
});
