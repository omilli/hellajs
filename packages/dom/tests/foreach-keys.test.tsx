import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { flush, signal } from "@hellajs/core";
import { resetTestState } from "@utils/test-helpers.js";
import { mount, ForEach } from "@hellajs/dom";
import { mark, template, text } from "@hellajs/dom/runtime";
import type { TestItem } from "./helpers";
import { createList, createKeyedList, getListTexts } from "./helpers";

beforeEach(() => {
  resetTestState();
});

describe("dom", () => {
  describe("ForEach keys", () => {
    test("updates list with keyless items using index fallback", () => {
      const items = signal(["a", "b", "c"]);
      mount(
        <ul>
          <ForEach each={items} use={(item: string) => <li>{item}</li>}></ForEach>
        </ul>,
      );

      expect(getListTexts()).toEqual(["a", "b", "c"]);

      items(["b", "a", "c"]);
      flush();
      expect(getListTexts()).toEqual(["b", "a", "c"]);

      items(["x", "y"]);
      flush();
      expect(getListTexts()).toEqual(["x", "y"]);
    });

    test("duplicate keys keep last-wins semantics", () => {
      const items = signal([1, 2, 1]);
      mount(() => createList(items));

      expect(getListTexts()).toEqual(["Item 1", "Item 2", "Item 1"]);

      items([1, 1, 3]);
      flush();
      expect(getListTexts()).toEqual(["Item 1", "Item 1", "Item 3"]);
    });

    test("uses item.id as fallback key", () => {
      const alice = { id: 1, name: "Alice" };
      const bob = { id: 2, name: "Bob" };
      const charlie = { id: 3, name: "Charlie" };
      const items = signal<TestItem[]>([alice, bob, charlie]);

      const renderer = (item: TestItem) => <li>{item.name}</li>;
      mount(() => createList(items, renderer));

      expect(getListTexts()).toEqual(["Alice", "Bob", "Charlie"]);

      const liNodes = Array.from(document.querySelectorAll("li"));
      const aliceNode = liNodes[0];
      const bobNode = liNodes[1];
      const charlieNode = liNodes[2];

      items([charlie, alice, bob]);
      flush();

      const reorderedNodes = Array.from(document.querySelectorAll("li"));
      expect(getListTexts()).toEqual(["Charlie", "Alice", "Bob"]);

      expect(reorderedNodes[0]).toBe(charlieNode);
      expect(reorderedNodes[1]).toBe(aliceNode);
      expect(reorderedNodes[2]).toBe(bobNode);

      items([alice, charlie, bob]);
      flush();

      const swappedNodes = Array.from(document.querySelectorAll("li"));
      expect(swappedNodes[0]).toBe(aliceNode);
      expect(swappedNodes[1]).toBe(charlieNode);
      expect(swappedNodes[2]).toBe(bobNode);
    });

    test("uses item.id as fallback key for non-HellaNode use return", () => {
      const alice = { id: 1, name: "Alice" };
      const bob = { id: 2, name: "Bob" };
      const items = signal([alice, bob]);

      mount(
        <ul>
          <ForEach each={items} use={(item: typeof alice) => item.name}></ForEach>
        </ul>,
      );

      expect(document.querySelector("ul")?.textContent).toBe("AliceBob");

      items([bob, alice]);
      flush();

      expect(document.querySelector("ul")?.textContent).toBe("BobAlice");
    });

    test("updates non-HellaNode keyless items using index fallback", () => {
      const items = signal(["a", "b", "c"]);
      mount(
        <ul>
          <ForEach each={items} use={(item: string) => item}></ForEach>
        </ul>,
      );

      expect(document.querySelector("ul")?.textContent).toBe("abc");

      items(["x", "y"]);
      flush();
      expect(document.querySelector("ul")?.textContent).toBe("xy");

      items(["b", "a"]);
      flush();
      expect(document.querySelector("ul")?.textContent).toBe("ba");
    });

    test("key-only reconciliation reuses DOM nodes and preserves signal children", () => {
      const name1 = signal("Alice");
      const name2 = signal("Bob");
      interface ReactiveItem {
        id: number;
        name: typeof name1;
      }
      const items = signal<ReactiveItem[]>([
        { id: 1, name: name1 },
        { id: 2, name: name2 },
      ]);

      mount(
        <ul>
          <ForEach
            each={items}
            use={(item: ReactiveItem) => <li key={item.id}>{item.name}</li>}
          ></ForEach>
        </ul>,
      );

      expect(getListTexts()).toEqual(["Alice", "Bob"]);
      const firstNodes = Array.from(document.querySelectorAll("li"));

      name1("ALICE");
      flush();
      expect(getListTexts()).toEqual(["ALICE", "Bob"]);

      items([
        { id: 1, name: name1 },
        { id: 2, name: name2 },
      ]);
      flush();

      const reusedNodes = Array.from(document.querySelectorAll("li"));
      expect(reusedNodes[0]).toBe(firstNodes[0]);
      expect(reusedNodes[1]).toBe(firstNodes[1]);

      name2("BOB");
      flush();
      expect(getListTexts()).toEqual(["ALICE", "BOB"]);
    });

    test("renders explicit-key items without a key attribute and reuses nodes through prepend and reorder", () => {
      interface KeyedItem {
        uid: number;
        name: string;
      }
      const items = signal<KeyedItem[]>([
        { uid: 1, name: "A" },
        { uid: 2, name: "B" },
        { uid: 3, name: "C" },
      ]);
      const renderer = (item: KeyedItem) => <li key={item.uid}>{item.name}</li>;

      mount(() => createList(items, renderer));
      expect(getListTexts()).toEqual(["A", "B", "C"]);
      expect(document.querySelector("li")!.outerHTML).toBe("<li>A</li>");
      const mountedNodes = Array.from(document.querySelectorAll("li"));
      const nodeByName = new Map(mountedNodes.map((li) => [li.textContent, li]));

      items([
        { uid: 0, name: "Z" },
        { uid: 1, name: "A" },
        { uid: 2, name: "B" },
        { uid: 3, name: "C" },
      ]);
      flush();
      expect(getListTexts()).toEqual(["Z", "A", "B", "C"]);
      const afterPrepend = Array.from(document.querySelectorAll("li"));
      expect(afterPrepend[1]).toBe(nodeByName.get("A"));
      expect(afterPrepend[3]).toBe(nodeByName.get("C"));

      items([
        { uid: 3, name: "C" },
        { uid: 0, name: "Z" },
        { uid: 2, name: "B" },
        { uid: 1, name: "A" },
      ]);
      flush();
      expect(getListTexts()).toEqual(["C", "Z", "B", "A"]);
      const afterReorder = Array.from(document.querySelectorAll("li"));
      expect(afterReorder[0]).toBe(nodeByName.get("C"));
      expect(afterReorder[3]).toBe(nodeByName.get("A"));
    });

    test("renders a spread-carried key without an attribute and reuses nodes by key", () => {
      interface KeyedItem {
        uid: number;
        name: string;
      }
      const items = signal<KeyedItem[]>([
        { uid: 1, name: "A" },
        { uid: 2, name: "B" },
      ]);
      const renderer = (item: KeyedItem) => {
        const attrs = { key: item.uid, class: "item" };
        return <li {...attrs}>{item.name}</li>;
      };

      mount(() => createList(items, renderer));
      expect(getListTexts()).toEqual(["A", "B"]);
      expect(document.querySelector("li")!.outerHTML).toBe('<li class="item">A</li>');
      const nodeA = Array.from(document.querySelectorAll("li"))[0];

      items([
        { uid: 2, name: "B" },
        { uid: 1, name: "A" },
      ]);
      flush();
      expect(getListTexts()).toEqual(["B", "A"]);
      expect(Array.from(document.querySelectorAll("li"))[1]).toBe(nodeA);
    });

    test("renders no key attribute for a keyed element mounted outside ForEach", () => {
      mount(
        <div id="solo" key="solo-key">
          x
        </div>,
      );
      expect(document.getElementById("solo")!.outerHTML).toBe('<div id="solo">x</div>');
    });

    test("extractor reconciles retained keys without re-invoking use", () => {
      const items = signal<TestItem[]>([
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ]);
      const renderer = vi.fn((item: TestItem) => <li>{item.name}</li>);

      mount(() => createKeyedList(items, (item) => item.id, renderer));
      expect(renderer).toHaveBeenCalledTimes(2);

      const current = items();
      items([current[0]!, current[1]!]);
      flush();
      expect(renderer).toHaveBeenCalledTimes(2);
      expect(getListTexts()).toEqual(["A", "B"]);

      items([current[0]!, current[1]!, { id: 3, name: "C" }]);
      flush();
      expect(renderer).toHaveBeenCalledTimes(3);
      expect(getListTexts()).toEqual(["A", "B", "C"]);
    });

    test("extractor reuses the node for a same-key different-item reference", () => {
      const items = signal<TestItem[]>([{ id: 1, name: "A" }]);
      const renderer = (item: TestItem) => <li>{item.name}</li>;

      mount(() => createKeyedList(items, (item) => item.id, renderer));
      const nodeBefore = document.querySelector("li");

      items([{ id: 1, name: "A-prime" }]);
      flush();
      expect(document.querySelector("li")).toBe(nodeBefore);
      expect(nodeBefore?.textContent).toBe("A");
    });

    test("extractor reorders the DOM when two middle items swap", () => {
      const alice = { id: 1, name: "Alice" };
      const bob = { id: 2, name: "Bob" };
      const charlie = { id: 3, name: "Charlie" };
      const items = signal<TestItem[]>([alice, bob, charlie]);
      const renderer = (item: TestItem) => <li>{item.name}</li>;

      mount(() => createKeyedList(items, (item) => item.id, renderer));
      const liNodes = Array.from(document.querySelectorAll("li"));

      items([charlie, alice, bob]);
      flush();

      const reorderedNodes = Array.from(document.querySelectorAll("li"));
      expect(getListTexts()).toEqual(["Charlie", "Alice", "Bob"]);
      expect(reorderedNodes[0]).toBe(liNodes[2]);
      expect(reorderedNodes[1]).toBe(liNodes[0]);
      expect(reorderedNodes[2]).toBe(liNodes[1]);
    });

    test("extractor initial render invokes use once per item", () => {
      const items = signal<TestItem[]>([
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ]);
      const renderer = vi.fn((item: TestItem) => <li>{item.name}</li>);

      mount(() => createKeyedList(items, (item) => item.id, renderer));

      expect(renderer).toHaveBeenCalledTimes(2);
      expect(getListTexts()).toEqual(["A", "B"]);
    });

    test("index-fallback keys re-create the node when a new item reference lands at the same position", () => {
      interface IndexItem {
        name: string;
      }
      const items = signal<IndexItem[]>([{ name: "A" }]);
      const renderer = (item: IndexItem) => <li>{item.name}</li>;

      mount(() => createList(items, renderer));
      const nodeBefore = document.querySelector("li");

      items([{ name: "A" }]);
      flush();

      expect(document.querySelector("li")).not.toBe(nodeBefore);
      expect(getListTexts()).toEqual(["A"]);
    });

    test("keyed reconciliation reads props.key off flagged build fns and preserves node identity across a swap", () => {
      const items = signal(["a", "b", "c"]);
      const Row = (label: string) =>
        mark(
          () => {
            const root = template(`<li><span class="lbl"></span></li>`)();
            text(root.children[0]!, label);
            return root;
          },
          { key: label },
        );

      mount(
        <ul>
          <ForEach each={items} use={(item: string) => Row(item)}></ForEach>
        </ul>,
      );

      const lis = () => Array.from(document.querySelectorAll("li"));
      expect(lis().map((li) => li.textContent)).toEqual(["a", "b", "c"]);
      const second = lis()[1]!;

      items(["c", "b", "a"]);
      flush();

      expect(lis().map((li) => li.textContent)).toEqual(["c", "b", "a"]);
      expect(lis()[1]).toBe(second);
    });
  });
});
