import { describe, expect, test, vi } from "vite-plus/test";
import { effect, flush, signal } from "@hellajs/core";

describe("core", () => {
  describe("signal equality option", () => {
    test("equals returning true suppresses propagation and keeps the old reference", () => {
      const todos = signal<{ id: number }[]>([{ id: 1 }], {
        equals: (a, b) => a.length === b.length && a.every((t, i) => t.id === b[i]!.id),
      });

      const runs = vi.fn(() => {
        todos();
      });
      effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      const before = todos();
      todos([{ id: 1 }]); // Content-equal, new reference
      flush();
      expect(runs).toHaveBeenCalledTimes(1); // No propagation
      expect(todos()).toBe(before); // Old reference kept
    });

    test("equals returning false propagates and stores the new value", () => {
      const todos = signal<{ id: number }[]>([{ id: 1 }], {
        equals: (a, b) => a.length === b.length && a.every((t, i) => t.id === b[i]!.id),
      });

      const runs = vi.fn(() => {
        todos();
      });
      effect(runs);

      todos([{ id: 1 }, { id: 2 }]); // Content-different
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(todos()).toEqual([{ id: 1 }, { id: 2 }]);
    });

    test("Object.is equals distinguishes -0 from 0", () => {
      const s = signal(0, { equals: Object.is });

      const runs = vi.fn(() => {
        s();
      });
      effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      s(-0); // Object.is(0, -0) is false: propagates where the default === would skip
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(Object.is(s(), -0)).toBe(true);
    });

    test("equals compares against the freshest value across sequential writes", () => {
      const s = signal<number>(1, { equals: Object.is });

      const runs = vi.fn(() => {
        s();
      });
      effect(runs);

      s(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      s(1); // Back to a previous value: Object.is(2, 1) is false, propagates
      flush();
      expect(runs).toHaveBeenCalledTimes(3);

      s(1); // Same as freshest: no propagation
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("signal without initial value accepts an options object", () => {
      const s = signal<string | undefined>(undefined, { equals: Object.is });

      expect(s()).toBeUndefined();

      const runs = vi.fn(() => {
        s();
      });
      effect(runs);

      s("hello");
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(s()).toBe("hello");

      s(undefined);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
      expect(s()).toBeUndefined();
    });

    test("empty options and undefined equals behave as default reference equality", () => {
      const withEmpty = signal(1, {});
      const withUndefined = signal(1, { equals: undefined });

      const runsEmpty = vi.fn(() => {
        withEmpty();
      });
      effect(runsEmpty);
      const runsUndefined = vi.fn(() => {
        withUndefined();
      });
      effect(runsUndefined);

      withEmpty(1); // Same reference/value: no propagation
      withUndefined(1);
      flush();
      expect(runsEmpty).toHaveBeenCalledTimes(1);
      expect(runsUndefined).toHaveBeenCalledTimes(1);

      withEmpty(2);
      withUndefined(2);
      flush();
      expect(runsEmpty).toHaveBeenCalledTimes(2);
      expect(runsUndefined).toHaveBeenCalledTimes(2);
    });

    test("non-function equals throws a validation error", () => {
      expect(() =>
        signal(0, { equals: 42 as unknown as (a: number, b: number) => boolean }),
      ).toThrow("[core] signal: equals must be a function, received number");
    });
  });
});
