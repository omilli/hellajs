import { describe, test, expect } from "vite-plus/test";
import { store } from "@hellajs/store";

describe("store", () => {
  describe("data", () => {
    test("creates store with all data types", () => {
      const data = store({
        num: 42,
        str: "hello",
        bool: true,
        arr: [1, 2, 3],
        obj: { nested: "value" },
        nullVal: null,
        undefinedVal: undefined,
        func: () => "helper",
      });

      expect(data.num()).toBe(42);
      expect(data.str()).toBe("hello");
      expect(data.bool()).toBe(true);
      expect(data.arr()).toEqual([1, 2, 3]);
      expect(data.obj.nested()).toBe("value");
      expect(data.nullVal()).toBe(null);
      expect(data.undefinedVal()).toBeUndefined();
      expect(data.func()).toBe("helper");
    });

    test("sets values on primitives and nested objects", () => {
      const data = store({
        num: 42,
        str: "hello",
        obj: { nested: "value" },
      });

      data.num(100);
      data.str("world");
      data.obj.nested("updated");

      expect(data.num()).toBe(100);
      expect(data.str()).toBe("world");
      expect(data.obj.nested()).toBe("updated");
    });

    test("external reassignment of signal properties throws TypeError", () => {
      const data = store({ value: "a" });

      expect(() => {
        // @ts-expect-error signal-backed properties are non-writable — reassignment would drop reactivity
        data.value = 42;
      }).toThrow(TypeError);

      expect(data.$snapshot()).toEqual({ value: "a" });
      data.value("b");
      expect(data.$snapshot()).toEqual({ value: "b" });
    });

    test("external reassignment of nested store properties throws TypeError", () => {
      const data = store({ nested: { count: 0 } });

      expect(() => {
        // @ts-expect-error nested-store properties are non-writable — reassignment would drop reactivity
        data.nested = { group: { cleanup: () => {} } };
      }).toThrow(TypeError);

      expect(data.nested.count()).toBe(0);
    });
  });
});
