import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { effect, flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { hasState, mount, raw, registry } from "@hellajs/dom";
import {
  child,
  component,
  direct,
  fragment,
  hook,
  mark,
  on,
  prop,
  template,
  text,
} from "@hellajs/dom/runtime";
import type { ComponentFn } from "@hellajs/dom";
import { awaitCleaned } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("runtime", () => {
    test("template caches one builder per html string", () => {
      const html = `<div id="rt-a"><span class="lbl"></span></div>`;
      const build = template(html);
      expect(template(html)).toBe(build);
    });

    test("template clones return distinct state-initialized roots", () => {
      const build = template(`<div id="rt-a"><span class="lbl"></span></div>`);
      const first = build();
      const second = build();
      expect(first).not.toBe(second);
      expect(first.isEqualNode(second)).toBe(true);
      expect(hasState(first)).toBe(true);
      let stateAtStart = false;
      mark(() => {
        const root = build();
        stateAtStart = hasState(root);
        return root;
      })();
      expect(stateAtStart).toBe(true);
    });

    test.each([
      ["plain text only", "[dom] template: html must contain a root element"],
      [42 as unknown as string, "[dom] template: html must be a string"],
    ])("template rejects html without a root element or a non-string html", (html, message) => {
      expect(() => template(html)).toThrow(message);
    });

    test("mark rejects a non-function", () => {
      expect(() => mark(42 as unknown as () => Element)).toThrow(
        "[dom] mark: fn must be a function",
      );
    });

    test("template(html, ns) parses in the foreign namespace and caches per html+ns", () => {
      const SVG_NS = "http://www.w3.org/2000/svg";
      const html = `<circle id="rt-ns-direct" r="4"/>`;
      const build = template(html, SVG_NS);
      const host = document.createElementNS(SVG_NS, "svg");
      document.body.append(host);
      host.append(build());
      const el = document.getElementById("rt-ns-direct")!;
      expect(el.namespaceURI).toBe(SVG_NS);
      expect(el.constructor.name).toBe("SVGCircleElement");
      // Same html + ns reuses the cached builder; the same html without ns parses in HTML
      // context under a separate cache key.
      expect(template(html, SVG_NS)).toBe(build);
      expect(template(html)).not.toBe(build);
    });

    test("template(html) without ns parses in HTML context (backward-compatible arm)", () => {
      const root = template(`<div id="rt-ns-plain"/>`)();
      expect(root.namespaceURI).toBe("http://www.w3.org/1999/xhtml");
      expect(root.constructor.name).toBe("HTMLDivElement");
    });

    test("fragment clones splay on append and state-inits the scope-carrying first child", () => {
      const build = fragment(`<p id="rt-fp1"></p><i id="rt-fp2"></i>`);
      const clone = build();
      const host = document.createElement("div");
      host.appendChild(clone);
      expect(clone.childNodes.length).toBe(0);
      expect(host.children.length).toBe(2);
      expect(hasState(host.children[0]!)).toBe(true);
    });

    test("fragment rejects a non-string html", () => {
      expect(() => fragment(null as unknown as string)).toThrow(
        "[dom] fragment: html must be a string",
      );
    });

    test('text renders a static zero as "0"', () => {
      mount(
        <div id="rt-text-host">
          <span id="rt-zero"></span>
        </div>,
      );
      text(document.getElementById("rt-zero")!, 0);
      expect(document.getElementById("rt-zero")!.textContent).toBe("0");
    });

    test("text updates reactive text in place and disposes with the parent", async () => {
      const name = signal("a");
      mount(
        <div id="rt-text-host">
          <span id="rt-live"></span>
        </div>,
      );
      const live = document.getElementById("rt-live")!;
      text(live, name);
      expect(live.textContent).toBe("a");
      name("b");
      flush();
      expect(live.textContent).toBe("b");
      document.getElementById("rt-text-host")!.remove();
      await awaitCleaned(live);
      name("c");
      flush();
      expect(live.textContent).toBe("b");
    });

    test("prop applies static class and data attributes", () => {
      mount(
        <div id="rt-prop-host">
          <span id="rt-prop"></span>
        </div>,
      );
      const el = document.getElementById("rt-prop")!;
      prop(el, "class", "static");
      expect(el.getAttribute("class")).toBe("static");
      prop(el, "data-kind", "fixed");
      expect(el.getAttribute("data-kind")).toBe("fixed");
    });

    test("prop memoizes equal reactive runs", () => {
      mount(
        <div id="rt-prop-host">
          <span id="rt-prop"></span>
        </div>,
      );
      const el = document.getElementById("rt-prop")!;
      const theme = signal("red");
      const trigger = signal(0);
      const classNameSetter = vi.fn();
      Object.defineProperty(el, "className", {
        set: classNameSetter,
        get: () => "",
      });
      prop(el, "class", () => {
        trigger();
        return theme();
      });
      expect(classNameSetter).toHaveBeenCalledTimes(1);
      theme("blue");
      flush();
      expect(classNameSetter).toHaveBeenCalledTimes(2);
      trigger(1);
      flush();
      expect(classNameSetter).toHaveBeenCalledTimes(2);
    });

    test("on wires a delegated click handler", () => {
      const clickTracker = vi.fn();
      const build = mark(() => {
        const root = template(`<button id="rt-btn" type="button">go</button>`)();
        on(root, "click", clickTracker);
        return root;
      });
      mount(<div id="rt-wire-host"></div>);
      child(document.getElementById("rt-wire-host")!, build);
      const btn = document.getElementById("rt-btn")!;
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(clickTracker).toHaveBeenCalledTimes(1);
    });

    test("direct wires a focus handler on the element", () => {
      const focusTracker = vi.fn();
      const build = mark(() => {
        const root = template(`<button id="rt-btn" type="button">go</button>`)();
        direct(root, "focus", focusTracker);
        return root;
      });
      mount(<div id="rt-wire-host"></div>);
      child(document.getElementById("rt-wire-host")!, build);
      const btn = document.getElementById("rt-btn")!;
      btn.dispatchEvent(new Event("focus"));
      expect(focusTracker).toHaveBeenCalledTimes(1);
    });

    test("hook fires afterMount at the lifecycle point", async () => {
      const mountTracker = vi.fn();
      const build = mark(() => {
        const root = template(`<button id="rt-btn" type="button">go</button>`)();
        hook(root, "afterMount", mountTracker);
        return root;
      });
      mount(<div id="rt-wire-host"></div>);
      child(document.getElementById("rt-wire-host")!, build);
      for (let i = 0; i < 50; i++) {
        if (mountTracker.mock.calls.length > 0) break;
        await delay();
      }
      expect(mountTracker).toHaveBeenCalledTimes(1);
    });

    test("child wires every compiled input class", () => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      child(host, "str");
      child(host, 0);
      const toggle = signal(true);
      child(host, () => (toggle() ? <b id="rt-b">bold</b> : "plain"));
      child(host, ["arr-a", mark(() => template(`<i id="rt-i1"></i>`)()), "arr-b"]);
      child(host, raw(`<u id="rt-u"></u>`));
      expect(host.textContent).toContain("str");
      expect(host.textContent).toContain("0");
      expect(document.getElementById("rt-b")).not.toBeNull();
      toggle(false);
      flush();
      expect(document.getElementById("rt-b")).toBeNull();
      expect(host.textContent).toContain("plain");
      toggle(true);
      flush();
      expect(document.getElementById("rt-b")).not.toBeNull();
      expect(document.getElementById("rt-i1")).not.toBeNull();
      expect(document.getElementById("rt-u")).not.toBeNull();
      child(
        host,
        mark(() => template(`<em id="rt-em"></em>`)()),
      );
      child(
        host,
        component((() => mark(() => template(`<code id="rt-code"></code>`)())) as ComponentFn, {}),
      );
      expect(document.getElementById("rt-em")).not.toBeNull();
      expect(document.getElementById("rt-code")).not.toBeNull();
    });

    // Old behavior "child mounts a HellaNode child through the walker": the walker
    // accepted hand-built HellaNode children. The flip rejects them at the child() gate —
    // compiled builds emit runtime calls, never HellaNode literals.
    test("child throws on a hand-built HellaNode child", () => {
      const host = document.createElement("div");
      document.body.appendChild(host);
      expect(() => child(host, { tag: "b", children: ["bold"] })).toThrow(
        "[dom] child: hand-built HellaNode input is not supported",
      );
    });

    test("component wrapping a fn-returning component drains inner effects on removal", async () => {
      const count = signal(0);
      const innerTracker = vi.fn<() => number>(count);
      const bodyTracker = vi.fn<() => number>(count);
      const Counter = () => {
        effect(bodyTracker);
        return mark(() => {
          const root = template(`<div id="rt-comp"><span class="v"></span></div>`)();
          text(root.children[0]!, count);
          registry.addEffect(root, innerTracker);
          return root;
        });
      };
      mount(<div id="rt-comp-host"></div>);
      child(document.getElementById("rt-comp-host")!, component(Counter as ComponentFn, {}));
      const root = document.getElementById("rt-comp")!;
      expect(root).not.toBeNull();
      expect(innerTracker).toHaveBeenCalledTimes(1);
      count(1);
      flush();
      expect(document.querySelector("#rt-comp .v")!.textContent).toBe("1");
      document.getElementById("rt-comp-host")!.remove();
      await awaitCleaned(root);
      const innerRuns = innerTracker.mock.calls.length;
      const bodyRuns = bodyTracker.mock.calls.length;
      count(2);
      flush();
      expect(innerTracker).toHaveBeenCalledTimes(innerRuns);
      expect(bodyTracker).toHaveBeenCalledTimes(bodyRuns);
    });

    test("flagged fns resolve under a parent with overlay parity and chained component scopes", async () => {
      const count = signal(0);
      const innerTracker = vi.fn<() => number>(count);
      const outerTracker = vi.fn<() => number>(count);
      const Inner = () =>
        mark(() => {
          const root = template(`<div id="rt-inner"><span></span></div>`)();
          registry.addEffect(root, innerTracker);
          return root;
        });
      const Outer = () => {
        effect(outerTracker);
        return component(Inner as ComponentFn, {});
      };
      mount(<div id="rt-ol-host"></div>);
      child(document.getElementById("rt-ol-host")!, component(Outer as ComponentFn, {}));
      const root = document.getElementById("rt-inner")!;
      expect(root).not.toBeNull();
      document.getElementById("rt-ol-host")!.remove();
      await awaitCleaned(root);
      const innerRuns = innerTracker.mock.calls.length;
      const outerRuns = outerTracker.mock.calls.length;
      count(9);
      flush();
      expect(innerTracker).toHaveBeenCalledTimes(innerRuns);
      expect(outerTracker).toHaveBeenCalledTimes(outerRuns);
    });
  });
});
