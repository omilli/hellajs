import { describe, expect, test, vi } from "vite-plus/test";
import { computed, effect, flush, signal } from "@hellajs/core";

describe("core", () => {
  describe("computed equality option", () => {
    test("equals returning true keeps the old reference and skips downstream effects", () => {
      const items = signal([1, 2, 3]);
      const doubled = computed(() => items().map((x) => x * 2), {
        equals: (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
      });

      const runs = vi.fn(() => {
        doubled();
      });
      effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      const before = doubled();
      items([1, 2, 3]); // New array reference, same content: recomputes to an equal result
      flush();
      expect(runs).toHaveBeenCalledTimes(1); // Downstream not re-run
      expect(doubled()).toBe(before); // Old cached reference retained
    });

    test("equals returning false propagates to subscribers", () => {
      const items = signal([1, 2, 3]);
      const doubled = computed(() => items().map((x) => x * 2), {
        equals: (a, b) => a.length === b.length && a.every((v, i) => v === b[i]),
      });

      const runs = vi.fn(() => {
        doubled();
      });
      effect(runs);

      items([4]); // Content-different: propagates
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(doubled()).toEqual([8]);
    });

    test("skips equals on the first evaluation", () => {
      const equals = vi.fn<(oldValue: number, newValue: number) => boolean>(() => true);
      const c = computed(() => 1, { equals });
      expect(c()).toBe(1);
      expect(equals).not.toHaveBeenCalled();
    });

    test("applies equals when the previous result is undefined", () => {
      const toggle = signal(true);
      const equals = vi.fn<(oldValue: number | undefined, newValue: number | undefined) => boolean>(
        () => true,
      );
      const c = computed(() => (toggle() ? undefined : 1), { equals });
      expect(c()).toBeUndefined(); // First evaluation: equals skipped

      const runs = vi.fn(() => {
        c();
      });
      effect(runs);
      toggle(false);
      flush();
      expect(c()).toBeUndefined(); // equals ran with (undefined, 1) and kept the old result
      expect(equals).toHaveBeenCalledTimes(1);
      expect(equals).toHaveBeenCalledWith(undefined, 1);
      expect(runs).toHaveBeenCalledTimes(1); // The held result never reached the effect
    });

    test("keeps applying equals after the result becomes undefined again", () => {
      const toggle = signal(true);
      const equals = vi.fn<(oldValue: number | undefined, newValue: number | undefined) => boolean>(
        () => true,
      );
      const c = computed(() => (toggle() ? 1 : undefined), { equals });
      expect(c()).toBe(1);
      toggle(false);
      expect(c()).toBe(1); // Equal per comparator: the old result is kept
      expect(equals).toHaveBeenCalledWith(1, undefined);
    });

    test("applies equals after an auto-GC rebuild", () => {
      const toggle = signal(true);
      const equals = vi.fn<(oldValue: number | undefined, newValue: number | undefined) => boolean>(
        () => true,
      );
      const c = computed(() => (toggle() ? undefined : 1), { equals });
      expect(c()).toBeUndefined();

      const dispose = effect(() => {
        c();
      });
      dispose(); // c loses its last subscriber: unwatched marks it for a lazy rebuild
      toggle(false);
      expect(c()).toBeUndefined(); // The rebuild compares against the stale-but-real undefined
      expect(equals).toHaveBeenCalledWith(undefined, 1);
    });

    test("skips equals after a throwing first evaluation", () => {
      const getter = vi
        .fn<(previousValue?: number) => number>(() => 1)
        .mockImplementationOnce(() => {
          throw new Error("boom");
        });
      const equals = vi.fn<(oldValue: number | undefined, newValue: number | undefined) => boolean>(
        () => true,
      );
      const c = computed(getter, { equals });
      expect(() => c()).toThrow("boom");
      expect(c()).toBe(1); // That success is the first real evaluation
      expect(equals).not.toHaveBeenCalled();
    });

    test("non-function equals throws a validation error", () => {
      expect(() =>
        computed(() => 1, { equals: "nope" as unknown as (a: number, b: number) => boolean }),
      ).toThrow("[core] computed: equals must be a function, received string");
    });
  });
});
