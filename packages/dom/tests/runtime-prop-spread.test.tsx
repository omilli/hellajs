import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { mount, onError, peekState } from "@hellajs/dom";
import { child, errorConfig, hook, mark, on, prop, template } from "@hellajs/dom/runtime";
import type { ErrorContext } from "@hellajs/dom";
import { withCapturedConsole } from "./helpers";

/** The compiler runtime-spread emission shape: every spread key funnels through `prop(anchor, k, source[k])`. */
const applySpread = (el: Element, source: Record<string, unknown>) => {
  Object.keys(source).forEach((k) => prop(el, k, source[k]));
};

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("runtime prop spread", () => {
    test("prop routes a spread on:click handler: no invocation at wiring, exactly one on dispatch", () => {
      const clickTracker = vi.fn();
      const build = mark(() => {
        const root = template(`<button id="rt-spread-on" type="button">go</button>`)();
        applySpread(root, { "on:click": clickTracker });
        return root;
      });
      mount(<div id="rt-spread-on-host"></div>);
      child(document.getElementById("rt-spread-on-host")!, build);
      const btn = document.getElementById("rt-spread-on")!;
      expect(clickTracker).not.toHaveBeenCalled();
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(clickTracker).toHaveBeenCalledTimes(1);
    });

    test("prop routes a spread on:click emitted after an explicit on(): the spread wins", () => {
      const explicit = vi.fn();
      const forwarded = vi.fn();
      const build = mark(() => {
        const root = template(`<button id="rt-spread-win" type="button">go</button>`)();
        on(root, "click", explicit);
        applySpread(root, { "on:click": forwarded });
        return root;
      });
      mount(<div id="rt-spread-win-host"></div>);
      child(document.getElementById("rt-spread-win-host")!, build);
      document
        .getElementById("rt-spread-win")!
        .dispatchEvent(new MouseEvent("click", { bubbles: true }));
      expect(forwarded).toHaveBeenCalledTimes(1);
      expect(explicit).not.toHaveBeenCalled();
    });

    test("prop routes a spread e: key: the direct handler fires and a spec forwards its options", () => {
      const focusTracker = vi.fn();
      const onceTracker = vi.fn();
      const build = mark(() => {
        const root = template(`<input id="rt-spread-e">`)();
        applySpread(root, {
          "e:focus": focusTracker,
          "e:change": { handler: onceTracker, options: { once: true } },
        });
        return root;
      });
      mount(<div id="rt-spread-e-host"></div>);
      child(document.getElementById("rt-spread-e-host")!, build);
      const input = document.getElementById("rt-spread-e")!;
      input.dispatchEvent(new Event("focus"));
      expect(focusTracker).toHaveBeenCalledTimes(1);
      input.dispatchEvent(new Event("change"));
      input.dispatchEvent(new Event("change"));
      expect(onceTracker).toHaveBeenCalledTimes(1);
    });

    test("prop routes a spread hook:afterMount: fires at the lifecycle point, accumulative with an explicit hook", async () => {
      const spreadHook = vi.fn();
      const explicitHook = vi.fn();
      const build = mark(() => {
        const root = template(`<p id="rt-spread-hook">x</p>`)();
        hook(root, "afterMount", explicitHook);
        applySpread(root, { "hook:afterMount": spreadHook });
        return root;
      });
      mount(<div id="rt-spread-hook-host"></div>);
      child(document.getElementById("rt-spread-hook-host")!, build);
      for (let i = 0; i < 50; i++) {
        if (spreadHook.mock.calls.length > 0 && explicitHook.mock.calls.length > 0) break;
        await delay();
      }
      expect(spreadHook).toHaveBeenCalledTimes(1);
      expect(explicitHook).toHaveBeenCalledTimes(1);
    });

    test("prop routes a spread error: key: dispatch runs through the merged config and errorConfig's own build stays the reset target", () => {
      withCapturedConsole(() => {
        const ownBuild = mark(() => template(`<b id="rt-err-own">own</b>`)());
        const spreadFallback = mark(() => template(`<i id="rt-err-fb">fallback</i>`)());
        let captured: ErrorContext | undefined;
        onError((_error, context) => {
          captured = context;
          return context.config?.fallback?.(_error) ?? null;
        });
        const shouldThrow = signal(false);
        const build = mark(() => {
          const root = template(`<div id="rt-err-boundary"><span id="rt-err-deep"></span></div>`)();
          errorConfig(root, { boundary: true }, ownBuild);
          applySpread(root, {
            "error:fallback": () => spreadFallback,
            "error:category": "spread",
          });
          const deep = root.children[0]!;
          prop(deep, "class", () => {
            if (shouldThrow()) throw new Error("boom");
            return "calm";
          });
          return root;
        });
        mount(<div id="rt-err-host"></div>);
        child(document.getElementById("rt-err-host")!, build);
        const boundaryEl = document.getElementById("rt-err-boundary")!;
        expect(peekState(boundaryEl)?.originalBuild).toBe(ownBuild);
        shouldThrow(true);
        flush();
        expect(captured?.config?.category).toBe("spread");
        expect(boundaryEl.querySelector("#rt-err-fb")).not.toBeNull();
        captured?.reset?.();
        expect(boundaryEl.querySelector("#rt-err-own")).not.toBeNull();
        expect(boundaryEl.querySelector("#rt-err-fb")).toBeNull();
      });
    });

    test("prop keeps non-family colon keys on the attribute path", () => {
      mount(
        <div id="rt-spread-colon-host">
          <a id="rt-spread-colon"></a>
        </div>,
      );
      const anchor = document.getElementById("rt-spread-colon")!;
      applySpread(anchor, { "xlink:href": "#page" });
      expect(anchor.getAttribute("xlink:href")).toBe("#page");
    });

    test("prop keeps the reactive-effect path for non-prefixed function values through a spread", () => {
      const value = signal("a");
      const build = mark(() => {
        const root = template(`<span id="rt-spread-reactive"></span>`)();
        applySpread(root, { "data-x": value });
        return root;
      });
      mount(<div id="rt-spread-reactive-host"></div>);
      child(document.getElementById("rt-spread-reactive-host")!, build);
      const el = document.getElementById("rt-spread-reactive")!;
      expect(el.getAttribute("data-x")).toBe("a");
      value("b");
      flush();
      expect(el.getAttribute("data-x")).toBe("b");
    });
  });
});
