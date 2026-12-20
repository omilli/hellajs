import { describe, test, expect, beforeEach } from "vite-plus/test";
import { resetTestState } from "@utils/test-helpers.js";
import { mount } from "@hellajs/dom";

// No explicit feature import by design: the compiler emits the custom-elements side-effect import
// for any program with hyphenated tag names, and both tags here compile through the plugin. The
// `<my-icon>` clone upgrading at all is the proof that the emission carries it.

class MockChart extends HTMLElement {
  data: { series: number[] } | null = null;
  rows: unknown[] = [];
}

class MockIcon extends HTMLElement {}

customElements.define("x-chart", MockChart);
customElements.define("my-icon", MockIcon);

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("custom element props", () => {
    test("assigns an object prop to the element property on a defined custom element", () => {
      const points = { series: [1, 2, 3] };
      mount(<x-chart id="chart" data={points}></x-chart>);

      expect((document.getElementById("chart") as MockChart).data).toBe(points);
    });

    test("assigns an array prop to the element property by reference", () => {
      const rows = ["a", "b"];
      mount(<x-chart id="chart" rows={rows}></x-chart>);

      expect((document.getElementById("chart") as MockChart).rows).toBe(rows);
      expect(document.getElementById("chart")!.getAttribute("rows")).toBe(null);
    });

    test("joins class arrays instead of property-assigning on a custom element", () => {
      mount(<x-chart id="chart" class={["a", "b"]}></x-chart>);

      expect(document.getElementById("chart")!.getAttribute("class")).toBe("a b");
    });

    test("removeAttributes falsy props before the property branch can assign", () => {
      mount(<x-chart id="chart" data={false}></x-chart>);

      const chart = document.getElementById("chart") as MockChart;
      expect(chart.getAttribute("data")).toBe(null);
      expect(chart.data).toBe(null);
    });

    test("stringifies object props on standard elements", () => {
      mount(<div id="el" data-config={{ mode: "fast" }}></div>);

      expect(document.getElementById("el")!.getAttribute("data-config")).toBe("[object Object]");
    });

    test("compiles a hyphenated tag whose template clone upgrades to the defined element", () => {
      mount(<my-icon id="icon"></my-icon>);

      expect(document.getElementById("icon")).toBeInstanceOf(MockIcon);
    });
  });
});
