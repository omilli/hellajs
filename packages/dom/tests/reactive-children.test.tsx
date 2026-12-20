import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { resetTestState } from "@utils/test-helpers.js";
import { mount, hydrate, ForEach } from "@hellajs/dom";
import { component } from "@hellajs/dom/runtime";
import type { HellaChildren, ComponentFn, TemplateBuildFn } from "@hellajs/dom";
import { twoTargetContainer } from "./helpers";

beforeEach(() => {
  resetTestState();
});

// The vendored-component codegen shape: children re-interpolated through the compiled JSX path
const Box = (props: { children?: HellaChildren }) => <div id="box">{() => props.children}</div>;

describe("dom", () => {
  describe("reactive children", () => {
    test("renders a function child returning a node through a component child slot", () => {
      mount(<Box>{() => <b>sync</b>}</Box>);

      expect(document.getElementById("box")!.innerHTML).toBe("<b>sync</b>");
    });

    test("renders a function child returning a node array through a component child slot", () => {
      const rows = ["a", "b", "c"];

      mount(<Box>{() => rows.map((row) => <p>{row}</p>)}</Box>);

      expect(document.getElementById("box")!.textContent).toBe("abc");
      expect(document.getElementById("box")!.querySelectorAll("p").length).toBe(3);
    });

    test("renders the JSX compile shape (children array) identically", () => {
      mount(component(Box as ComponentFn, { children: [() => <i>jsx</i>] }) as TemplateBuildFn);

      expect(document.getElementById("box")!.innerHTML).toBe("<i>jsx</i>");
    });

    test("swaps component-slot child nodes when the source signal changes", () => {
      const items = signal(["one", "two"]);

      mount(<Box>{() => items().map((item) => <p>{item}</p>)}</Box>);
      const box = document.getElementById("box")!;
      expect(box.textContent).toBe("onetwo");

      items(["one", "two", "three"]);
      flush();
      expect(box.textContent).toBe("onetwothree");
      expect(box.querySelectorAll("p").length).toBe(3);

      items(["one"]);
      flush();
      expect(box.textContent).toBe("one");
      expect(box.querySelectorAll("p").length).toBe(1);
    });

    test("renders a function child resolving to an isDynamic component through a component slot", () => {
      const items = signal(["x", "y"]);

      mount(
        <Box>{() => ForEach({ each: items, use: (item: string) => <span>{item}</span> })}</Box>,
      );
      const box = document.getElementById("box")!;
      expect(box.textContent).toBe("xy");

      items(["x", "y", "z"]);
      flush();
      expect(box.textContent).toBe("xyz");
    });

    test("keeps reactive text children inside children arrays as text, in place", () => {
      const count = signal(7);

      mount(component(Box as ComponentFn, { children: [count] }) as TemplateBuildFn);
      const box = document.getElementById("box")!;
      expect(box.textContent).toBe("7");
      const textNode = box.firstChild!;
      expect(textNode.nodeType).toBe(Node.TEXT_NODE);

      count(8);
      flush();
      expect(box.textContent).toBe("8");
      expect(box.firstChild).toBe(textNode);
    });

    test("hydrates a component-slot reactive region and re-renders on signal change", async () => {
      const { container, client } = await twoTargetContainer(`
        import { signal } from "@hellajs/core";
        const items = signal(["a", "b"]);
        const Box = (props) => <div id="box">{() => props.children}</div>;
        const App = () => <Box>{() => items().map((item) => <p>{item}</p>)}</Box>;
        const __out = { App, items };
      `);

      hydrate(client.App as TemplateBuildFn, container);
      const box = container.querySelector("#box")!;
      expect(box.querySelectorAll("p").length).toBe(2);

      (client.items as (v: string[]) => void)(["a", "b", "c"]);
      flush();
      expect(box.querySelectorAll("p").length).toBe(3);
      expect(box.textContent).toBe("abc");
    });
  });
});
