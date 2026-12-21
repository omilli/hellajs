import { describe, test, expect, vi } from "vite-plus/test";
import { signal } from "@hellajs/core";
import { ssr } from "@hellajs/ssr";
import type { HellaNode } from "@hellajs/dom";

describe("ssr attributes", () => {
  test("renders a function-ref prop's initial signal value as an attribute", () => {
    const value = signal("x");
    expect(ssr(<input value={value} />)).toBe('<input value="x">');
  });

  test("escapes attribute values", () => {
    // Static attribute value (a function-ref prop resolves via resolveValue — mirrors renderProp).
    expect(ssr(<div title={'a"&<b'}></div>)).toBe('<div title="a&quot;&amp;&lt;b"></div>');
  });

  test("skips prefixed props keys (routed to live buckets at mount)", () => {
    const handler = vi.fn(() => "EMITTED");
    const node = {
      tag: "button",
      props: {
        "on:click": handler,
        "e:input": handler,
        "hook:afterMount": handler,
        "error:catch": handler,
        disabled: true,
      },
      children: [],
    } as unknown as HellaNode;
    expect(ssr(node)).toBe("<button disabled></button>");
    expect(handler).not.toHaveBeenCalled();
  });

  test("stringifies spread-resolved plain attrs and skips prefix-carrying spread keys", () => {
    // Runtime cloneWithValues already merged the spread: ssr sees resolved props
    // only, so prefixed keys inside the spread skip exactly like declared ones.
    const attrs = { disabled: true, title: "t", "on:click": () => {} };
    expect(ssr(<button class="b" {...attrs}></button>)).toBe(
      '<button class="b" disabled title="t"></button>',
    );
  });

  test("omits declared key prop from serialized output", () => {
    expect(
      ssr(
        <li key={7} class="row">
          x
        </li>,
      ),
    ).toBe('<li class="row">x</li>');
  });

  test("omits spread key prop from serialized output", () => {
    const attrs = { key: 7, class: "row" };
    expect(ssr(<li {...attrs}>x</li>)).toBe('<li class="row">x</li>');
  });

  test("renders void elements without a closing tag", () => {
    expect(ssr(<img src={"a.jpg"} />)).toBe('<img src="a.jpg">');
  });

  test("renders boolean true as a bare attribute", () => {
    expect(ssr(<input disabled={true} />)).toBe("<input disabled>");
  });

  test("joins array attribute values with spaces", () => {
    expect(ssr(<div class={["a", "b"]}></div>)).toBe('<div class="a b"></div>');
  });

  test("filters falsy entries when joining array attributes", () => {
    expect(ssr(<div class={["a", false, null, undefined, "b"]}></div>)).toBe(
      '<div class="a b"></div>',
    );
  });

  test("omits array attributes when every entry is falsy", () => {
    expect(ssr(<div class={[false, null, ""]}></div>)).toBe("<div></div>");
  });

  test("omits falsy attributes", () => {
    expect(ssr(<div class={false} id={undefined}></div>)).toBe("<div></div>");
  });

  test("serializes a style object to kebab-case declarations (byte-parity with dom renderProp)", () => {
    // The literal below is the exact string the dom style-props suite asserts on the
    // mounted element's style attribute — client and server must agree byte-for-byte.
    expect(ssr(<div style={{ color: "red", fontSize: "12px" }}>x</div>)).toBe(
      '<div style="color:red; font-size:12px">x</div>',
    );
  });

  test("skips falsy declarations inside a style object", () => {
    expect(
      ssr(<div style={{ color: "red", display: undefined, margin: null, padding: "" }}></div>),
    ).toBe('<div style="color:red"></div>');
  });

  test.each([
    { name: "empty", style: {} },
    { name: "all-falsy", style: { color: "", display: undefined } },
  ])("omits style attribute when a style object is $name", ({ style }) => {
    expect(ssr(<div style={style}></div>)).toBe("<div></div>");
  });

  test("serializes a plain string style attribute verbatim", () => {
    expect(ssr(<div style="color:red"></div>)).toBe('<div style="color:red"></div>');
  });

  test("serializes a null-prototype style object", () => {
    const style = Object.assign(Object.create(null) as Record<string, string>, {
      color: "red",
      fontSize: "12px",
    });
    expect(ssr(<div style={style}></div>)).toBe('<div style="color:red; font-size:12px"></div>');
  });

  test("stringifies a non-plain object style via the generic attribute path", () => {
    class StyleBox {
      toString() {
        return "color:blue";
      }
    }
    expect(ssr(<div style={new StyleBox() as unknown as string}></div>)).toBe(
      '<div style="color:blue"></div>',
    );
  });
});
