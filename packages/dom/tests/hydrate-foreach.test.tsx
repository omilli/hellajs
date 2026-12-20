import { describe, test, expect, beforeEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { resetTestState } from "@utils/test-helpers.js";
import { hydrate } from "@hellajs/dom";
import type { TemplateBuildFn } from "@hellajs/dom";
import { twoTargetContainer, suppressWarn } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("hydrate ForEach", () => {
    test("adopts keyed server-rendered items and reconciles updates", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([
          { id: 1, text: "a" },
          { id: 2, text: "b" },
          { id: 3, text: "c" },
        ]);
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(item) => (
                <li id={"item-" + item.id}>{item.text}</li>
              )}
            ></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      const li1Before = container.querySelector("#item-1")!;
      const li2Before = container.querySelector("#item-2")!;

      hydrate(client.App as TemplateBuildFn, container);
      expect(container.querySelector("#item-1")).toBe(li1Before);
      expect(container.querySelector("#item-2")).toBe(li2Before);

      const items = client.items as (v?: unknown) => unknown[];
      items([...items(), { id: 4, text: "d" }]);
      flush();
      expect(container.querySelector("#item-4")!.textContent).toBe("d");

      items((items() as { id: number }[]).filter((i) => i.id !== 2));
      flush();
      expect(container.querySelector("#item-2")).toBeNull();
      expect(container.querySelectorAll("li").length).toBe(3);
    });

    test("adopts server-rendered keyed items without key attributes and reconciles a prepend", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([
          { uid: 1, text: "a" },
          { uid: 2, text: "b" },
          { uid: 3, text: "c" },
        ]);
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(item) => (
                <li key={item.uid} id={"item-" + item.uid}>
                  {item.text}
                </li>
              )}
            ></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      expect(container.querySelector("li")!.outerHTML).toBe('<li id="item-1">a</li>');
      const bBefore = container.querySelector("#item-2")!;
      const cBefore = container.querySelector("#item-3")!;

      hydrate(client.App as TemplateBuildFn, container);
      expect(container.querySelectorAll("[key]")).toHaveLength(0);
      expect(container.querySelector("#item-2")).toBe(bBefore);

      const items = client.items as (v?: unknown) => unknown[];
      items([{ uid: 0, text: "z" }, ...items()]);
      flush();
      expect(container.querySelector("#item-0")!.textContent).toBe("z");
      expect(container.querySelector("#item-3")).toBe(cBefore);
    });

    test("adopts index-keyed items by position", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([{ v: "a" }, { v: "b" }]);
        const App = () => (
          <ul id="list">
            <ForEach each={items} use={(item) => <li>{item.v}</li>}></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      const lisBefore = Array.from(container.querySelectorAll("li"));

      hydrate(client.App as TemplateBuildFn, container);
      const lisAfter = Array.from(container.querySelectorAll("li"));
      expect(lisAfter.length).toBe(2);
      expect(lisAfter[0]).toBe(lisBefore[0]);
      expect(lisAfter[1]).toBe(lisBefore[1]);
    });

    test("adopts nested ForEach regions", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const groups = signal([
          { id: "g1", items: [{ id: "a" }, { id: "b" }] },
          { id: "g2", items: [{ id: "c" }] },
        ]);
        const App = () => (
          <div id="root">
            <ForEach
              each={groups}
              use={(g) => (
                <ul id={g.id}>
                  <ForEach
                    each={g.items}
                    use={(i) => <li id={g.id + "-" + i.id}>{i.id}</li>}
                  ></ForEach>
                </ul>
              )}
            ></ForEach>
          </div>
        );
        const __out = { App, groups };
      `);
      const aBefore = container.querySelector("#g1-a")!;
      const cBefore = container.querySelector("#g2-c")!;

      hydrate(client.App as TemplateBuildFn, container);
      expect(container.querySelector("#g1-a")).toBe(aBefore);
      expect(container.querySelector("#g2-c")).toBe(cBefore);
    });

    test("wires on:click handlers inside adopted ForEach items", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const count = signal(0);
        const items = [{ id: "a" }, { id: "b" }];
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(item) => (
                <li id={"item-" + item.id}>
                  <button id={"btn-" + item.id} on:click={() => count(count() + 1)}>
                    {"clicked " + count()}
                  </button>
                </li>
              )}
            ></ForEach>
          </ul>
        );
        const __out = { App, count };
      `);
      const btnBefore = container.querySelector("#btn-a")!;

      hydrate(client.App as TemplateBuildFn, container);
      const btn = container.querySelector("#btn-a")!;
      expect(btn).toBe(btnBefore);
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      flush();
      expect((client.count as () => number)()).toBe(1);
      expect(container.querySelector("#btn-a")).toBe(btnBefore);
    });

    test("updates reactive content inside an adopted ForEach item on a signal change", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const count = signal(0);
        const items = [{ id: "a" }];
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(item) => <li id={"item-" + item.id}>{"n " + count()}</li>}
            ></ForEach>
          </ul>
        );
        const __out = { App, count };
      `);
      const liBefore = container.querySelector("#item-a")!;

      hydrate(client.App as TemplateBuildFn, container);
      expect(container.querySelector("#item-a")).toBe(liBefore);
      expect(container.querySelector("#item-a")!.textContent).toBe("n 0");

      (client.count as (v: number) => void)(3);
      flush();
      expect(container.querySelector("#item-a")).toBe(liBefore);
      expect(container.querySelector("#item-a")!.textContent).toBe("n 3");
    });

    test("appends post-hydrate ForEach items after the last adopted item", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([{ id: 1 }, { id: 2 }, { id: 3 }]);
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(i) => <li id={"item-" + i.id}>{i.id}</li>}
            ></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);

      hydrate(client.App as TemplateBuildFn, container);
      const items = client.items as (v?: unknown) => unknown[];
      items([...items(), { id: 4 }]);
      flush();
      expect(Array.from(container.querySelectorAll("li")).map((li) => li.id)).toEqual([
        "item-1",
        "item-2",
        "item-3",
        "item-4",
      ]);
    });

    test("pairs non-build item results positionally in the adoption branch", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal(["a"]);
        const App = () => (
          <ul id="list">
            <ForEach each={items} use={(name) => name}></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      hydrate(client.App as TemplateBuildFn, container);
      const ul = container.querySelector("#list")!;
      expect(ul.textContent).toBe("a");
      const textBefore = ul.firstChild!;

      (client.items as (v?: unknown) => unknown[])(["a", "b"]);
      flush();
      expect(container.querySelector("#list")!.textContent).toBe("ab");
      expect(container.querySelector("#list")!.firstChild).toBe(textBefore);
    });

    test("throws when an adopted item resolves to a fragment build", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        const items = ["a"];
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(item) => (
                <>
                  <li>{item}</li>
                </>
              )}
            ></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      // Real ssr output wraps each item in its own sub-region markers, so a fragment item's
      // gathered node count never matches and the mismatch degrade throws first (already
      // covered by the mount-side fragment tests). Hand-set the count-matched shape the
      // claim arm itself must see — the divergence probe idiom of the mismatch tests.
      container.innerHTML = '<ul id="list"><!--[--><li>a</li><!--]--></ul>';

      expect(() => hydrate(client.App as TemplateBuildFn, container)).toThrow(
        "[dom] ForEach: use must return a single element",
      );
    });

    test("falls back to re-mount on a ForEach count-mismatch", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([{ id: 1 }, { id: 2 }, { id: 3 }]);
        const App = () => (
          <ul id="list">
            <ForEach
              each={items}
              use={(i) => <li id={"item-" + i.id}>{i.id}</li>}
            ></ForEach>
          </ul>
        );
        const __out = { App, items };
      `);
      container.querySelector("#item-2")!.remove();

      suppressWarn(() => {
        hydrate(client.App as TemplateBuildFn, container);
      });
      expect(container.querySelectorAll("li").length).toBe(3);
    });

    test("preserves siblings outside a ForEach region on count-mismatch", async () => {
      const { container, client } = await twoTargetContainer(`
        import { ForEach } from "@hellajs/dom";
        import { signal } from "@hellajs/core";
        const items = signal([{ id: 1 }, { id: 2 }, { id: 3 }]);
        const App = () => (
          <div id="root">
            <span id="lead">L</span>
            <ul id="list">
              <ForEach
                each={items}
                use={(i) => <li id={"item-" + i.id}>{i.id}</li>}
              ></ForEach>
            </ul>
            <span id="trail">T</span>
          </div>
        );
        const __out = { App, items };
      `);
      container.querySelector("#item-2")!.remove();

      suppressWarn(() => {
        hydrate(client.App as TemplateBuildFn, container);
      });
      expect(container.querySelectorAll("li").length).toBe(3);
      expect(container.querySelector("#trail")!.textContent).toBe("T");
      expect(container.querySelector("#lead")!.textContent).toBe("L");
    });
  });
});
