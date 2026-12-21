import { describe, test, expect, vi } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { store } from "@hellajs/store";
import type { StoreEquals } from "@hellajs/store";
import { effectRuns } from "./helpers";

class Bag {
  constructor(props: Record<string, number>) {
    Object.assign(this, props);
  }
}

describe("store", () => {
  describe("equals", () => {
    test("skips equal-content array writes without waking readers", () => {
      const data = store({ items: [1, 2] }, { equals: { items: "structural" } });
      const tracker = effectRuns(() => data.items());

      expect(tracker).toHaveBeenCalledTimes(1);
      data.items([1, 2]);
      flush();

      // Contract change (deep collections): whole-callable reads return a fresh
      // plain array per call; equal-content writes still wake nothing
      expect(tracker).toHaveBeenCalledTimes(1);
      expect(data.items()).toEqual([1, 2]);
    });

    test("compares Date leaves by time with 'structural'", () => {
      const data = store(
        { when: new Date("2026-01-01T00:00:00Z") },
        { equals: { when: "structural" } },
      );
      const tracker = effectRuns(() => data.when());

      data.when(new Date("2026-01-01T00:00:00Z"));
      flush();
      expect(tracker).toHaveBeenCalledTimes(1);
      expect(data.when().getTime()).toBe(new Date("2026-01-01T00:00:00Z").getTime());

      data.when(new Date("2026-01-02T00:00:00Z"));
      flush();
      expect(tracker).toHaveBeenCalledTimes(2);
      expect(data.when().getTime()).toBe(new Date("2026-01-02T00:00:00Z").getTime());
    });

    test("custom comparator suppresses equal writes and propagates unequal ones", () => {
      const data = store(
        { count: 0 },
        {
          equals: { count: (prev: number, next: number) => Math.abs(next - prev) < 3 },
        },
      );
      const tracker = effectRuns(() => data.count());

      data.count(2);
      flush();
      expect(tracker).toHaveBeenCalledTimes(1);
      expect(data.count()).toBe(0);

      data.count(10);
      flush();
      expect(tracker).toHaveBeenCalledTimes(2);
      expect(data.count()).toBe(10);
    });

    test("threads nested equals maps into nested stores", () => {
      const data = store({ user: { name: "a" } }, { equals: { user: { name: () => true } } });
      const tracker = effectRuns(() => data.user.name());

      data.user.name("b");
      flush();
      expect(tracker).toHaveBeenCalledTimes(1);
      expect(data.user.name()).toBe("a");
    });

    test("runs equality after middleware on the transformed value", () => {
      const comparator = vi.fn<(prev: string, next: string) => boolean>(() => true);
      const data = store(
        { name: "A" },
        {
          middleware: { name: (v: string) => v.toUpperCase() },
          equals: { name: comparator },
        },
      );
      const tracker = effectRuns(() => data.name());

      data.name("b");
      flush();
      expect(comparator).toHaveBeenCalledWith("A", "B");
      expect(tracker).toHaveBeenCalledTimes(1);
    });

    test("update(partial) inherits the leaf comparator", () => {
      const data = store({ items: [1, 2] }, { equals: { items: "structural" } });
      const tracker = effectRuns(() => data.items());

      data.$update({ items: [1, 2] });
      flush();

      // Contract change (deep collections): fresh array per read; the comparator
      // applies per element, so an equal-content array writes nothing
      expect(tracker).toHaveBeenCalledTimes(1);
      expect(data.items()).toEqual([1, 2]);
    });

    test("throws at create time for an invalid equals value", () => {
      expect(() =>
        store(
          { count: 0 },
          {
            equals: {
              // @ts-expect-error 42 is neither a comparator nor "structural" — create must reject it
              count: 42,
            },
          },
        ),
      ).toThrow(
        '[store] store: equals for "count" must be a function or "structural", received number',
      );
    });

    test("ignores equals entries for keys the store does not define", () => {
      const extra = { ghost: "structural" } as StoreEquals<{ a: string }>;
      const data = store({ a: "hello" }, { equals: extra });

      data.a("world");
      expect(data.a()).toBe("world");
    });

    test("throws at create time for an invalid nested equals map", () => {
      expect(() =>
        store(
          { user: { name: "a" } },
          {
            equals: {
              // @ts-expect-error object keys accept nested maps only — 42 must be rejected
              user: 42,
            },
          },
        ),
      ).toThrow('[store] store: equals for "user" must be a nested equals map, received number');
    });

    test("rejects the 'structural' preset on object keys", () => {
      expect(() =>
        store(
          { user: { name: "a" } },
          {
            equals: {
              // @ts-expect-error 'structural' is a leaf preset — object keys require a nested map
              user: "structural",
            },
          },
        ),
      ).toThrow('[store] store: equals for "user" must be a nested equals map, received string');
    });

    test("ignores nested equals entries for keys the nested store does not define", () => {
      const data = store(
        { user: { name: "a" } },
        {
          equals: { user: { ghost: "structural" } as StoreEquals<{ name: string }> },
        },
      );

      data.user.name("b");
      expect(data.user.name()).toBe("b");
    });

    test.each([
      ["RegExp-flag", /x/, /x/g],
      ["prototype", new Date(0), /x/],
      ["own-key-count", new Bag({ a: 1 }), new Bag({ a: 1, b: 2 })],
    ])("records %s differences under 'structural'", (_label, initial, changed) => {
      const data = store({ value: initial }, { equals: { value: "structural" } });
      const tracker = effectRuns(data.value);
      (data.value as unknown as (v: unknown) => void)(changed);
      flush();
      expect(tracker).toHaveBeenCalledTimes(2);
      expect(data.value()).toEqual(changed);
    });
  });
});
