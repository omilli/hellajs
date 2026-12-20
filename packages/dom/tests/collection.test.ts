import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { $collection, checkMultiSelectors, multiSelectors, getState } from "@hellajs/dom";
import type { DomWrapper } from "@hellajs/dom";

beforeEach(() => {
  resetTestState(`
    <div id="app"></div>
    <span class="item">A</span>
    <span class="item">B</span>
    <input id="text-input" type="text" />
  `);
});

describe("dom", () => {
  describe("$collection", () => {
    test("selects existing elements", () => {
      const ref = $collection(".item");
      expect(ref.length).toBe(2);
      expect(ref()?.textContent).toBe("A");
      expect(ref(1)?.textContent).toBe("B");
    });

    test("sets static text on all matches", () => {
      const ref = $collection(".item");
      ref.text("Updated");
      expect(document.querySelectorAll(".item")[0]?.textContent).toBe("Updated");
      expect(document.querySelectorAll(".item")[1]?.textContent).toBe("Updated");
    });

    test("sets reactive text on all matches", () => {
      const content = signal("reactive");
      $collection(".item").text(content);
      expect(document.querySelectorAll(".item")[0]?.textContent).toBe("reactive");

      content("changed");
      flush();
      expect(document.querySelectorAll(".item")[0]?.textContent).toBe("changed");
    });

    test("sets static and reactive attributes", () => {
      const isActive = signal(false);

      $collection("#app").attr({
        "data-static": "value",
        class: () => (isActive() ? "active" : "inactive"),
      });

      const app = document.getElementById("app")!;

      expect(app.getAttribute("data-static")).toBe("value");
      expect(app.className).toBe("inactive");

      isActive(true);
      flush();

      expect(app.className).toBe("active");
    });

    test("routes text to an input's value", () => {
      const inputValue = signal("initial");

      $collection("#text-input").text(inputValue);

      const input = document.getElementById("text-input") as HTMLInputElement;

      expect(input.value).toBe("initial");
      expect(input.textContent).toBe("");

      inputValue("updated");
      flush();

      expect(input.value).toBe("updated");
    });

    test("attaches event handlers with context", () => {
      const clickHandler = vi.fn<(text: string) => void>(() => {});

      $collection(".item").on("click", function (this: Element) {
        clickHandler(this.textContent);
      });

      document.querySelectorAll(".item")[0]?.dispatchEvent(new Event("click"));
      expect(clickHandler).toHaveBeenCalledTimes(1);
      expect(clickHandler).toHaveBeenCalledWith("A");

      document.querySelectorAll(".item")[1]?.dispatchEvent(new Event("click"));
      expect(clickHandler).toHaveBeenCalledTimes(2);
      expect(clickHandler).toHaveBeenCalledWith("B");
    });

    test("forEach iteration with per-element logic", () => {
      const texts: string[] = [];

      $collection(".item").forEach((el: DomWrapper, idx: number) => {
        texts.push(el.node!.textContent!);
        el.text(`Item ${idx}`);
      });

      expect(texts).toEqual(["A", "B"]);
      expect(document.querySelectorAll(".item")[0]?.textContent).toBe("Item 0");
      expect(document.querySelectorAll(".item")[1]?.textContent).toBe("Item 1");
    });

    test("lazy binding for dynamic elements", () => {
      const clickHandler = vi.fn(() => {});
      const focusHandler = vi.fn(() => {});
      const content = signal("lazy");

      $collection(".lazy")
        .text(content)
        .attr({ "data-test": "value" })
        .on("click", clickHandler)
        .e("focus", { handler: focusHandler });

      expect(document.querySelector(".lazy")).toBeNull();

      const div = document.createElement("div");
      div.className = "lazy";
      document.body.appendChild(div);

      // Manually trigger the multi-selector check (normally done by MutationObserver)
      checkMultiSelectors();

      expect(document.querySelector(".lazy")?.textContent).toBe("lazy");
      expect(document.querySelector(".lazy")?.getAttribute("data-test")).toBe("value");

      document.querySelector(".lazy")?.dispatchEvent(new Event("click"));
      expect(clickHandler).toHaveBeenCalledTimes(1);

      document.querySelector(".lazy")?.dispatchEvent(new Event("focus"));
      expect(focusHandler).toHaveBeenCalledTimes(1);

      content("updated");
      flush();
      expect(document.querySelector(".lazy")?.textContent).toBe("updated");
    });

    test("dispose stops watching for elements", () => {
      const ref = $collection(".disposable").attr({ "data-processed": "true" });
      expect(multiSelectors.size).toBe(1);

      ref.dispose();
      expect(multiSelectors.size).toBe(0);

      const div = document.createElement("div");
      div.className = "disposable";
      document.body.appendChild(div);
      checkMultiSelectors();

      expect(document.querySelector(".disposable")?.getAttribute("data-processed")).toBeNull();
    });

    test("attaches lifecycle hooks to existing mounted elements", () => {
      resetTestState('<div id="container"></div>');

      const div1 = document.createElement("div");
      div1.className = "hookable";
      getState(div1).isMounted = true;

      const div2 = document.createElement("div");
      div2.className = "hookable";
      getState(div2).isMounted = true;

      document.getElementById("container")?.appendChild(div1);
      document.getElementById("container")?.appendChild(div2);

      const mountHandler = vi.fn(() => {});
      $collection(".hookable").hooks({
        afterMount: mountHandler,
      });

      expect(mountHandler).toHaveBeenCalledTimes(2);
    });

    test("chains text, attr, forEach, and on with reactive updates", () => {
      const count = signal(0);

      $collection(".item")
        .text(() => `Count: ${count()}`)
        .attr({ "data-reactive": "true" })
        .forEach((el: DomWrapper, idx: number) => el.attr({ "data-index": idx.toString() }))
        .on("click", () => count(count() + 1));

      flush();
      const items = document.querySelectorAll(".item");
      expect(items[0]?.textContent).toBe("Count: 0");
      expect(items[0]?.getAttribute("data-reactive")).toBe("true");
      expect(items[0]?.getAttribute("data-index")).toBe("0");
      expect(items[1]?.getAttribute("data-index")).toBe("1");

      items[0]?.dispatchEvent(new Event("click"));
      flush();
      expect(items[0]?.textContent).toBe("Count: 1");
    });

    test("index accessors read and write individual elements", () => {
      const ref = $collection(".item");

      expect(ref[0]?.node?.textContent).toBe("A");
      expect(ref[1]?.node?.textContent).toBe("B");

      ref[0]?.text("First");
      ref[1]?.text("Second");

      expect(document.querySelectorAll(".item")[0]?.textContent).toBe("First");
      expect(document.querySelectorAll(".item")[1]?.textContent).toBe("Second");
    });

    test("mutation callback schedules check", async () => {
      $collection(".scheduled").text("test");
      expect(multiSelectors.size).toBe(1);

      const div = document.createElement("div");
      div.className = "scheduled";
      document.body.appendChild(div);
      for (let __i = 0; __i < 50; __i++) {
        if (div.textContent === "test") break;
        await delay();
      }

      expect(div.textContent).toBe("test");
    });
  });
});
