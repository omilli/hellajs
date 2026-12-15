import { describe, expect, test, beforeEach } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { resetTestState, getStylesheet } from "@utils/test-helpers.js";
import { vars, removeVars, cssText } from "@hellajs/css";
import { withoutDocument } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("vars media", () => {
  test("media wraps default-scope variables in the at-rule", () => {
    vars({ bg: "#000" }, { media: "(prefers-color-scheme: dark)" });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (prefers-color-scheme:dark){:root{--bg:#000}}",
    );
  });

  test("media composes with scoped and prefix options", () => {
    vars({ x: { y: 1 } }, { media: "(min-width: 600px)", scoped: ".card", prefix: "ui" });

    flush();
    expect(getStylesheet("hella-vars")).toBe("@media (min-width:600px){.card{--ui-x-y:1}}");
  });

  test("same scope under different media coexists without overwriting", () => {
    vars({ bg: "#fff" }, { media: "(prefers-color-scheme: light)" });
    vars({ bg: "#000" }, { media: "(prefers-color-scheme: dark)" });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (prefers-color-scheme:light){:root{--bg:#fff}}@media (prefers-color-scheme:dark){:root{--bg:#000}}",
    );
  });

  test("reactive media vars rewrite the wrapped rule on signal write", () => {
    const bg = signal("#111");
    vars({ bg }, { media: "(prefers-color-scheme: dark)" });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (prefers-color-scheme:dark){:root{--bg:#111}}",
    );

    bg("#222");
    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (prefers-color-scheme:dark){:root{--bg:#222}}",
    );
  });

  test("removeVars removes only its media bucket", () => {
    const compact = { pad: "4px" };
    vars(compact, { media: "(min-width: 600px)" });
    vars({ bg: "#000" }, { media: "(prefers-color-scheme: dark)" });

    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (min-width:600px){:root{--pad:4px}}@media (prefers-color-scheme:dark){:root{--bg:#000}}",
    );

    removeVars(compact, { media: "(min-width: 600px)" });
    flush();
    expect(getStylesheet("hella-vars")).toBe(
      "@media (prefers-color-scheme:dark){:root{--bg:#000}}",
    );
  });

  test("server registration wraps media vars and cssText() carries them", () => {
    const [result, text] = withoutDocument((): [unknown, string] => [
      vars({ bg: "#000" }, { media: "(prefers-color-scheme: dark)" }),
      cssText(),
    ]);

    expect(result).toEqual({ bg: "var(--bg)" });
    expect(text).toBe("@media (prefers-color-scheme: dark) {\n  :root {\n    --bg: #000;\n  }\n}");
  });
});
