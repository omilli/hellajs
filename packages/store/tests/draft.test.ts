import { describe, test, expect } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { store } from "@hellajs/store";
import { effectRuns } from "./helpers";

function expectUnwritten(read: () => unknown, update: () => void): void {
  const tracker = effectRuns(read);
  flush();
  update();
  flush();
  expect(tracker).toHaveBeenCalledTimes(1);
}

describe("store", () => {
  describe("draft", () => {
    test("clones Date in draft update", () => {
      const data = store({ timestamp: new Date("2024-01-15T12:00:00Z") });
      const original = data.timestamp();

      data.$update((draft) => {
        draft.timestamp.setUTCHours(0, 0, 0, 0);
      });

      expect(data.timestamp()).toBeInstanceOf(Date);
      expect(data.timestamp()).not.toBe(original);
      expect(data.timestamp().getUTCHours()).toBe(0);
      expect(original.getUTCHours()).toBe(12);
    });

    test("clones Map in draft update", () => {
      const data = store({
        lookup: new Map([
          ["a", 1],
          ["b", 2],
        ]),
      });
      const original = data.lookup();

      data.$update((draft) => {
        draft.lookup.set("c", 3);
      });

      expect(data.lookup()).toBeInstanceOf(Map);
      expect(data.lookup()).not.toBe(original);
      expect(data.lookup().get("c")).toBe(3);
      expect(original.has("c")).toBe(false);
    });

    test("clones Set in draft update", () => {
      const data = store({ tags: new Set(["a", "b"]) });
      const original = data.tags();

      data.$update((draft) => {
        draft.tags.add("c");
      });

      expect(data.tags()).toBeInstanceOf(Set);
      expect(data.tags()).not.toBe(original);
      expect(data.tags().has("c")).toBe(true);
      expect(original.has("c")).toBe(false);
    });

    test("replaces RegExp via draft update", () => {
      const data = store({ pattern: /old/ });
      const original = data.pattern();

      data.$update((draft) => {
        draft.pattern = new RegExp("new", "g");
      });

      expect(data.pattern()).toBeInstanceOf(RegExp);
      expect(data.pattern()).not.toBe(original);
      expect(data.pattern().source).toBe("new");
      expect(data.pattern().flags).toBe("g");
    });

    test("clones deeply nested Map values in draft update", () => {
      const data = store({
        lookup: new Map<string, { name: string }>([["k", { name: "Alice" }]]),
      });

      data.$update((draft) => {
        draft.lookup.get("k")!.name = "Bob";
      });

      expect(data.lookup()).toBeInstanceOf(Map);
      // Contract change (deep collections): Map values are element stores, so the
      // granular read goes through the container's per-key store
      expect(data.lookup.get("k")!.name()).toBe("Bob");
    });

    test("leaves untouched Date signal unwritten", () => {
      const data = store({ timestamp: new Date("2024-01-15T12:00:00Z"), count: 0 });
      const original = data.timestamp();

      data.$update((draft) => {
        draft.count = 1;
      });

      expect(data.timestamp()).toBe(original);
    });

    test("leaves untouched object-element array unwritten", () => {
      const data = store({ items: [{ id: 1 }, { id: 2 }], count: 0 });
      const original = data.items();

      data.$update((draft) => {
        draft.count = 1;
      });

      // Contract change (deep collections): the whole-callable returns a fresh
      // plain array per read, so the no-write proof is element-store identity —
      // what keyed list rendering relies on — not array-reference identity
      expect(data.items()[0]).toBe(original[0]);
      expect(data.items()[1]).toBe(original[1]);
    });

    test("leaves untouched Map and Set signals unwritten", () => {
      const data = store({
        lookup: new Map([["a", 1]]),
        tags: new Set(["x"]),
        count: 0,
      });
      const originalMap = data.lookup();
      const originalSet = data.tags();

      data.$update((draft) => {
        draft.count = 1;
      });

      // Contract change (deep collections): whole-callable reads return fresh
      // containers, so the no-write proof is member identity, not container identity
      expect(data.lookup().get("a")).toBe(originalMap.get("a"));
      expect(data.tags().has("x")).toBe(originalSet.has("x"));
    });

    test("leaves untouched Set of objects unwritten", () => {
      const data = store({ members: new Set([{ id: 1 }, { id: 2 }]), count: 0 });
      const original = Array.from(data.members());

      data.$update((draft) => {
        draft.count = 1;
      });

      // Contract change (deep collections): whole-callable reads return a fresh
      // Set per call, so the no-write proof is element-store identity
      const after = Array.from(data.members());
      expect(after[0]).toBe(original[0]);
      expect(after[1]).toBe(original[1]);
    });

    test("rewrites a Set when an object member is mutated", () => {
      const data = store({ members: new Set([{ id: 1 }, { id: 2 }]) });

      data.$update((draft) => {
        for (const member of draft.members) {
          if (member.id === 1) {
            member.id = 99;
          }
        }
      });

      expect(data.members()).toBeInstanceOf(Set);
      // Contract change (deep collections): object members are element stores;
      // a whole-Set reconcile installs fresh stores for every member
      expect(Array.from(data.members()).some((member) => member.id() === 99)).toBe(true);
    });

    test("writes through duplicate-content Set swap in draft update", () => {
      const data = store({ tags: new Set<Record<string, number>>([{ x: 1 }, { x: 1 }]) });

      data.$update((draft) => {
        draft.tags = new Set<Record<string, number>>([{ x: 1 }, { y: 2 }]);
      });

      expect(Array.from(data.$snapshot().tags as Set<Record<string, number>>)).toEqual([
        { x: 1 },
        { y: 2 },
      ]);
    });

    test("writes through reversed duplicate-content Set swap in draft update", () => {
      const data = store({ tags: new Set<Record<string, number>>([{ x: 1 }, { y: 2 }]) });

      data.$update((draft) => {
        draft.tags = new Set([{ x: 1 }, { x: 1 }]);
      });

      expect(Array.from(data.$snapshot().tags as Set<Record<string, number>>)).toEqual([
        { x: 1 },
        { x: 1 },
      ]);
    });

    test("leaves identical-content Set swap unwritten", () => {
      const data = store({ tags: new Set([{ x: 1 }, { x: 1 }]) });
      expectUnwritten(data.tags, () =>
        data.$update((draft) => {
          draft.tags = new Set([{ x: 1 }, { x: 1 }]);
        }),
      );
    });

    test("leaves an identical-content array swap unwritten", () => {
      const data = store({ items: [1, 2] });

      expectUnwritten(data.items, () =>
        data.$update((draft) => {
          draft.items = [1, 2];
        }),
      );
    });

    test("compares NaN Set members by SameValueZero", () => {
      const data = store({ tags: new Set([Number.NaN, { x: 1 }]) });
      expectUnwritten(data.tags, () =>
        data.$update((draft) => {
          draft.tags = new Set([Number.NaN, { x: 1 }]);
        }),
      );
    });

    test("preserves class instance prototype when the draft mutates it", () => {
      class Point {
        x: number;
        constructor(x: number) {
          this.x = x;
        }
      }
      const data = store({ point: new Point(1), count: 0 });

      data.$update((draft) => {
        draft.point.x = 5;
      });

      expect(data.point()).toBeInstanceOf(Point);
      expect(data.point().x).toBe(5);
    });

    test.each([
      ["RegExp-flag", /x/, /x/g],
      ["prototype", new Date(0), /x/],
    ])("records %s differences through the draft path", (_label, initial, changed) => {
      const data = store({ value: initial });
      const tracker = effectRuns(data.value);
      data.$update((draft) => {
        draft.value = changed;
      });
      flush();
      expect(tracker).toHaveBeenCalledTimes(2);
      expect(data.value()).toEqual(changed);
    });

    test("throws when a draft removes a top-level key", () => {
      const data = store<{ a?: number; b: number }>({ a: 1, b: 2 });

      expect(() =>
        data.$update((draft) => {
          draft.b = 9;
          delete draft.a;
        }),
      ).toThrow('[store] $update: draft cannot remove key "a"');
      expect(data.b()).toBe(2);
    });

    test("throws when a draft removes a nested key", () => {
      const data = store<{ user: { a?: number; b: number } }>({ user: { a: 1, b: 2 } });

      expect(() =>
        data.$update((draft) => {
          draft.user.b = 9;
          delete draft.user.a;
        }),
      ).toThrow('[store] $update: draft cannot remove key "a"');
      expect(data.user.b()).toBe(2);
    });

    test("accepts a draft that removes a key and reassigns it", () => {
      const data = store<{ a?: number; b: number }>({ a: 1, b: 2 });

      expect(() =>
        data.$update((draft) => {
          delete draft.a;
          draft.a = 5;
        }),
      ).not.toThrow();
      expect(data.a?.()).toBe(5);
    });

    test("accepts a draft that assigns undefined to a key", () => {
      const data = store<{ a?: number; b: number }>({ a: 1, b: 2 });

      expect(() =>
        data.$update((draft) => {
          draft.a = undefined;
        }),
      ).not.toThrow();
      expect(data.a?.()).toBeUndefined();
    });
  });
});
