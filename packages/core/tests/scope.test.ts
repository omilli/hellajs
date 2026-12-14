import { describe, expect, test, vi } from "vite-plus/test";
import { computed, effect, flush, scope, signal } from "@hellajs/core";

describe("core", () => {
  describe("scope", () => {
    test("scope collects and disposes effects", () => {
      const count = signal(0);

      // Unscoped effect for comparison
      const unscopedRuns = vi.fn(() => {
        count();
      });
      const cleanupUnscoped = effect(unscopedRuns);

      // Scoped effects
      const scopedRuns = vi.fn(() => {
        count();
      });
      const dispose = scope(() => {
        effect(scopedRuns);
        effect(scopedRuns);
      });

      expect(scopedRuns).toHaveBeenCalledTimes(2);
      expect(unscopedRuns).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(scopedRuns).toHaveBeenCalledTimes(4);
      expect(unscopedRuns).toHaveBeenCalledTimes(2);

      // Dispose scope - unscoped continues
      dispose();
      count(2);
      flush();
      expect(scopedRuns).toHaveBeenCalledTimes(4);
      expect(unscopedRuns).toHaveBeenCalledTimes(3);

      cleanupUnscoped();
    });

    test("nested scopes dispose independently", () => {
      const count = signal(0);

      const outerRuns = vi.fn(() => {
        count();
      });
      const innerRuns = vi.fn(() => {
        count();
      });

      const disposeOuter = scope(() => {
        effect(outerRuns);

        const disposeInner = scope(() => {
          effect(innerRuns);
        });

        count(1);
        flush();
        expect(outerRuns).toHaveBeenCalledTimes(2);
        expect(innerRuns).toHaveBeenCalledTimes(2);

        disposeInner();
        count(2);
        flush();
        expect(outerRuns).toHaveBeenCalledTimes(3);
        expect(innerRuns).toHaveBeenCalledTimes(2);
      });

      disposeOuter();
      count(3);
      flush();
      expect(outerRuns).toHaveBeenCalledTimes(3);
    });

    test("scope works with auto-batched writes and computed", () => {
      const a = signal(0);
      const b = signal(0);

      const runs = vi.fn(() => {
        sum();
      });
      const sum = computed(() => a() + b());
      const dispose = scope(() => {
        effect(runs);
      });

      expect(runs).toHaveBeenCalledTimes(1);

      a(5);
      b(10);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      dispose();
      a(100);
      b(200);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("scope double-cleanup keeps effects disposed", () => {
      const count = signal(0);

      const runs = vi.fn(() => {
        count();
      });
      const dispose = scope(() => {
        effect(runs);
      });

      expect(runs).toHaveBeenCalledTimes(1);
      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      dispose();
      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      // Second cleanup is safe but effects stay disposed
      dispose();
      count(3);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("empty scopes return a shared no-op cleanup", () => {
      expect(scope(() => {})).toBe(scope(() => {}));
    });

    test("disposes every effect when one cleanup throws", () => {
      const s = signal(1);
      const bRuns = vi.fn(() => {
        s();
      });
      const dispose = scope(() => {
        effect(() => () => {
          throw new Error("boom");
        });
        effect(bRuns);
      });

      // The throwing cleanup does not stop the scope: B disposed too, so the
      // write reaches nothing and the drain runs clean
      expect(() => dispose()).toThrow("boom");
      s(2);
      expect(() => flush()).not.toThrow();
      expect(bRuns).toHaveBeenCalledTimes(1);
    });

    test("rethrows the first cleanup error when several throw", () => {
      const dispose = scope(() => {
        effect(() => () => {
          throw new Error("first");
        });
        effect(() => () => {
          throw new Error("second");
        });
      });
      expect(() => dispose()).toThrow("first");
    });

    test("a scope disposer that threw stays idempotent", () => {
      const dispose = scope(() => {
        effect(() => () => {
          throw new Error("boom");
        });
      });
      expect(() => dispose()).toThrow("boom");
      expect(() => dispose()).not.toThrow();
    });

    test("throws on a non-function scope callback", () => {
      expect(() => scope("x" as unknown as () => void)).toThrow(
        "[core] scope: fn must be a function, received string",
      );
    });
  });
});
