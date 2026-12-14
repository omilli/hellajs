import { describe, expect, test, vi } from "vite-plus/test";
import { computed, effect, flush, signal } from "@hellajs/core";

describe("core", () => {
  describe("signals", () => {
    test("signals store primitives and reference types", () => {
      // Primitives
      const num = signal(42);
      const str = signal("hello");
      const bool = signal(false);
      const nullable = signal<string | null>(null);
      const big = signal(123n);

      expect(num()).toBe(42);
      expect(str()).toBe("hello");
      expect(bool()).toBe(false);
      expect(nullable()).toBe(null);
      expect(big()).toBe(123n);

      // Reference types
      const obj = signal({ name: "Alice", age: 25 });
      const arr = signal([1, 2, 3]);
      const map = signal(new Map([["a", 1]]));
      const set = signal(new Set([1, 2]));
      const date = signal(new Date("2024-01-01"));
      const regex = signal(/^test$/);
      const fn = signal<() => string>(() => "initial");

      expect(obj().name).toBe("Alice");
      expect(arr()).toEqual([1, 2, 3]);
      expect(map().get("a")).toBe(1);
      expect(set().has(1)).toBe(true);
      expect(date().getFullYear()).toBe(2024);
      expect(regex().test("test")).toBe(true);
      expect(fn()()).toBe("initial");

      // Updates
      num(100);
      obj({ name: "Bob", age: 30 });
      fn(() => "updated");

      expect(num()).toBe(100);
      expect(obj().name).toBe("Bob");
      expect(fn()()).toBe("updated");
    });

    test("reference equality triggers updates on new object instances", () => {
      const obj = signal({ a: 1, b: 2 });
      const arr = signal([1, 2, 3]);

      const runs = vi.fn(() => {
        obj();
        arr();
      });
      effect(runs);

      expect(runs).toHaveBeenCalledTimes(1);

      // New object instances trigger updates (reference equality)
      obj({ a: 1, b: 2 });
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      arr([1, 2, 3]);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);

      // Same reference - no update
      const currentObj = obj();
      obj(currentObj);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);

      const currentArr = arr();
      arr(currentArr);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("primitives use value equality", () => {
      const num = signal(42);
      const str = signal("hello");
      const bool = signal(false);

      const runs = vi.fn(() => {
        num();
        str();
        bool();
      });
      effect(runs);

      expect(runs).toHaveBeenCalledTimes(1);

      // Same primitive values - no update
      num(42);
      str("hello");
      bool(false);
      flush();
      expect(runs).toHaveBeenCalledTimes(1);

      // Different values - updates
      num(100);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      str("world");
      flush();
      expect(runs).toHaveBeenCalledTimes(3);

      bool(true);
      flush();
      expect(runs).toHaveBeenCalledTimes(4);
    });

    test("signal without initial value returns undefined", () => {
      const s = signal<string>();
      expect(s()).toBeUndefined();
      s("hello");
      expect(s()).toBe("hello");
      s(undefined);
      expect(s()).toBeUndefined();
    });

    test("signal undefined initial value works in computed chain", () => {
      const name = signal<string>();
      const greeting = computed(() => `Hello, ${name() ?? "stranger"}`);

      expect(greeting()).toBe("Hello, stranger");

      name("Alice");
      expect(greeting()).toBe("Hello, Alice");

      name(undefined);
      expect(greeting()).toBe("Hello, stranger");
    });

    test("NaN-to-NaN writes do not propagate under the default equality", () => {
      const s = signal(NaN);

      const runs = vi.fn(() => {
        s();
      });
      effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      // NaN is self-equal under the default: writing NaN over NaN skips the write
      s(NaN);
      flush();
      expect(runs).toHaveBeenCalledTimes(1);

      // Finite transitions propagate normally
      s(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      // Same finite value: no propagation
      s(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      // Back to NaN is a real value change: propagates
      s(NaN);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
      expect(Number.isNaN(s())).toBe(true);
    });
  });
});
