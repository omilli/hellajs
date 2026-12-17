import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { mount, hydrate, ForEach, Lazy, Suspense } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import type { TemplateBuildFn } from "@hellajs/dom";

import { fallbackHandler, suppressWarn, twoTargetContainer } from "./helpers";

const SVG_NS = "http://www.w3.org/2000/svg";
const MATHML_NS = "http://www.w3.org/1998/Math/MathML";
const HTML_NS = "http://www.w3.org/1999/xhtml";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("svg and mathml namespaces", () => {
    test("mounts a root <svg> as an SVGSVGElement", () => {
      mount(<svg id="icon"></svg>);

      const el = document.getElementById("icon")!;
      expect(el.constructor.name).toBe("SVGSVGElement");
      expect(el.namespaceURI).toBe(SVG_NS);
    });

    test("mounts camelCase svg children as their SVG constructors", () => {
      mount(
        <svg>
          <clipPath id="clip"></clipPath>
          <linearGradient id="grad"></linearGradient>
        </svg>,
      );

      expect(document.getElementById("clip")!.constructor.name).toBe("SVGClipPathElement");
      expect(document.getElementById("grad")!.constructor.name).toBe("SVGLinearGradientElement");
    });

    test("resets to the HTML namespace inside <foreignObject>", () => {
      mount(
        <svg>
          <foreignObject id="host">
            <div id="html-child"></div>
          </foreignObject>
        </svg>,
      );

      expect(document.getElementById("host")!.namespaceURI).toBe(SVG_NS);
      const div = document.getElementById("html-child")!;
      expect(div.constructor.name).toBe("HTMLDivElement");
      expect(div.namespaceURI).toBe(HTML_NS);
    });

    test("mounts <math> and <mi> in the MathML namespace", () => {
      mount(
        <math id="formula">
          <mi id="var">x</mi>
        </math>,
      );

      expect(document.getElementById("formula")!.namespaceURI).toBe(MATHML_NS);
      expect(document.getElementById("var")!.namespaceURI).toBe(MATHML_NS);
      expect(document.getElementById("var")!.textContent).toBe("x");
    });

    test("mounts ForEach items in the SVG namespace under an <svg> parent", () => {
      const radii = signal([3, 5]);
      const App = () => (
        <svg id="list">
          <ForEach
            each={radii}
            use={(r: number) => <circle key={r} cx={r} cy={r} r={r}></circle>}
          ></ForEach>
        </svg>
      );

      mount(App);

      const circles = document.getElementById("list")!.querySelectorAll("circle");
      expect(circles.length).toBe(2);
      expect(circles[0]!.constructor.name).toBe("SVGCircleElement");
      expect(circles[1]!.constructor.name).toBe("SVGCircleElement");
      expect(circles[0]!.namespaceURI).toBe(SVG_NS);
    });

    test("updates a reactive child inside <svg> in place", () => {
      const label = signal("a");
      const App = () => (
        <svg>
          <text id="label">{label}</text>
        </svg>
      );

      mount(App);

      const text = document.getElementById("label")!;
      expect(text.constructor.name).toBe("SVGTextElement");
      expect(text.textContent).toBe("a");

      label("b");
      flush();
      expect(document.getElementById("label")).toBe(text);
      expect(text.textContent).toBe("b");
    });

    test("creates an error:fallback inside an SVG in the SVG namespace", () => {
      fallbackHandler();

      mount(
        <svg>
          <g error:fallback={(e: Error) => <text>{e.message}</text>}>
            {() => {
              throw new Error("boom");
            }}
          </g>
        </svg>,
        "#app",
      );
      expect(document.querySelector("#app text")?.namespaceURI).toBe(SVG_NS);
    });

    test("sets a reactive class prop as an attribute on an svg path element", () => {
      const cls = signal("edge");
      mount(
        <svg>
          <path id="seg" class={cls} d="M0 0 L10 10"></path>
        </svg>,
      );

      const path = document.getElementById("seg")!;
      expect(path.getAttribute("class")).toBe("edge");

      cls("hot");
      flush();
      expect(path.getAttribute("class")).toBe("hot");
    });

    test("resolves Lazy children into the SVG namespace under an <svg> parent", async () => {
      const App = () => (
        <svg id="icon">
          <Lazy loader={() => delay(<circle id="lazy-circle" r="4"></circle>)}></Lazy>
        </svg>
      );

      mount(App);
      await delay();

      const circle = document.getElementById("lazy-circle")!;
      expect(circle.constructor.name).toBe("SVGCircleElement");
      expect(circle.namespaceURI).toBe(SVG_NS);
    });

    test("mounts a JSX-shaped children array in the SVG namespace", () => {
      // JSX compiles <Suspense><circle/></Suspense> to component(Suspense, { children: [node] }) — an array
      mount(
        <svg id="icon">
          {component(Suspense, { children: [<circle id="jsx-circle" r="2"></circle>] })}
        </svg>,
      );

      const circle = document.getElementById("jsx-circle")!;
      expect(circle.constructor.name).toBe("SVGCircleElement");
      expect(circle.namespaceURI).toBe(SVG_NS);
    });

    test("compiles a dynamic-boundary svg interior to a namespaced template site", () => {
      const label = signal("a");
      mount(
        <svg>
          {label()}
          <g id="boundary-g">
            <circle id="boundary-c" r="4"></circle>
          </g>
        </svg>,
      );

      // The dynamic child splits the fold: the <g> subtree hoists as its own template site,
      // which the compiler emits with the svg parse namespace (static ancestry).
      const g = document.getElementById("boundary-g")!;
      const circle = document.getElementById("boundary-c")!;
      expect(g.namespaceURI).toBe(SVG_NS);
      expect(circle.namespaceURI).toBe(SVG_NS);
      expect(circle.constructor.name).toBe("SVGCircleElement");
    });

    test("parses a foreignObject template site with an HTML-namespace interior", () => {
      const label = signal("a");
      mount(
        <svg>
          {label()}
          <foreignObject>
            <div id="fo-site"></div>
          </foreignObject>
        </svg>,
      );

      // The <foreignObject> hoists as an svg-ns template site; its interior resets to HTML
      // (the integration point — the runtime walk mirrors it where the parser does not).
      const fo = document.getElementById("fo-site")!.parentNode as Element;
      const div = document.getElementById("fo-site")!;
      // happy-dom's HTML-context parse lowercases the tag at an HTML position (the old table
      // path produced the same); the namespace contract is what the rebuild guarantees.
      expect(fo.localName).toBe("foreignobject");
      expect(fo.namespaceURI).toBe(SVG_NS);
      expect(div.namespaceURI).toBe(HTML_NS);
      expect(div.constructor.name).toBe("HTMLDivElement");
    });

    test("hydrates an ssr'd svg region without mismatch warnings and wires reactivity", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const width = signal("24");
        const App = () => (
          <svg id="icon" width={width}>
            <clipPath id="clip">
              <rect width="10"></rect>
            </clipPath>
          </svg>
        );
        const __out = { App, width };
      `);
      const clipBefore = container.querySelector("#clip")!;

      const { warnings } = suppressWarn(() => hydrate(client.App as TemplateBuildFn, container));

      expect(warnings.length).toBe(0);
      expect(container.querySelector("#clip")).toBe(clipBefore);
      (client.width as (v: string) => void)("48");
      flush();
      expect(container.querySelector("#icon")!.getAttribute("width")).toBe("48");
    });
  });
});
