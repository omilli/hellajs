import { describe, test, expect } from "vite-plus/test";
import { signal } from "@hellajs/core";
import { raw } from "@hellajs/dom";
import { ssr } from "@hellajs/ssr";

describe("ssr raw child", () => {
  test("emits a raw child verbatim inside <!--[-->…<!--]--> markers", () => {
    expect(ssr(<main>{raw('<h1>Hi & "slot"</h1><p>x</p>')}</main>)).toBe(
      '<main><!--[--><h1>Hi & "slot"</h1><p>x</p><!--]--></main>',
    );
  });

  test("emits a reactive child resolving to raw HTML verbatim inside markers", () => {
    expect(ssr(<div>{signal(raw("<b>x</b>"))}</div>)).toBe("<div><!--[--><b>x</b><!--]--></div>");
  });
});
