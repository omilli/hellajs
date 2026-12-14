import { describe, expect, test, vi } from "vite-plus/test";
import { effect, flush, scope, signal } from "@hellajs/core";
import { delay } from "@utils/test-helpers.js";

describe("core", () => {
  describe("effects", () => {
    test("effects re-run on changes and stop after cleanup", () => {
      const count = signal(0);
      let lastValue = 0;

      // Basic effect with cleanup
      const runs = vi.fn(() => {
        lastValue = count();
      });
      const cleanup = effect(runs);

      expect(runs).toHaveBeenCalledTimes(1);
      expect(lastValue).toBe(0);

      count(5);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
      expect(lastValue).toBe(5);

      // Cleanup stops tracking
      cleanup();
      count(10);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("empty options behave identically to omitted options", () => {
      const count = signal(0);
      const runs = vi.fn<() => number>(count);
      const stop = effect(runs, {});
      expect(runs).toHaveBeenCalledTimes(1);

      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(2);

      // An options object without `separate` still links to the running parent:
      // the nested child detaches on dispose like a no-options effect
      const childRuns = vi.fn(() => {});
      let childStop: () => void = () => {};
      effect(() => {
        childStop = effect(childRuns, {});
      });
      expect(childRuns).toHaveBeenCalledTimes(1);
      childStop();
      count(2);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(1);
      expect(runs).toHaveBeenCalledTimes(3);

      stop();
      count(3);
      flush();
      expect(runs).toHaveBeenCalledTimes(3);
    });

    test("nested effects created during a parent re-run execute immediately", () => {
      const trigger = signal(0);
      const nestedRuns = vi.fn(() => {});
      effect(() => {
        trigger();
        effect(nestedRuns);
      });

      expect(nestedRuns).toHaveBeenCalledTimes(1);
      trigger(1);
      flush();
      expect(nestedRuns).toHaveBeenCalledTimes(2);
    });

    test("errors in an effect throw from the manual flush drain", () => {
      const count = signal(0);

      const cleanupBad = effect(() => {
        if (count() > 1) throw new Error("effect error");
      });

      // Effect throws when count exceeds threshold: the write schedules, the
      // manual drain surfaces the error to its caller
      count(2);
      expect(() => flush()).toThrow("effect error");

      // Error doesn't corrupt signal state
      expect(count()).toBe(2);

      // After cleanup, no more throws
      cleanupBad();
      count(5);
      expect(count()).toBe(5);
    });

    test("try/catch in effect preserves dependency tracking", () => {
      const data = signal(10);
      const shouldThrow = signal(true);
      let effectValue = 0;

      effect(() => {
        const throwFlag = shouldThrow();
        const value = data();
        try {
          if (throwFlag) throw new Error("effect fail");
          effectValue = value;
        } catch {
          effectValue = -1;
        }
      });

      expect(effectValue).toBe(-1);

      shouldThrow(false);
      flush();
      expect(effectValue).toBe(10);

      data(25);
      flush();
      expect(effectValue).toBe(25);
    });

    test("async operations in effects work via then chains", async () => {
      const id = signal(1);
      const result = signal<string>("init");

      effect(() => {
        const currentId = id();
        Promise.resolve(`data-${currentId}`).then((data) => {
          result(data);
        });
      });

      expect(result()).toBe("init");

      await delay();
      expect(result()).toBe("data-1");

      // Multi-hop: the drain runs the effect, then the .then chain's result
      // write schedules a second drain — cross them all with one macrotask
      id(2);
      await delay(0);
      expect(result()).toBe("data-2");
    });

    test("effect not double-queued when scheduled twice in same propagation", () => {
      const a = signal(0);
      const b = signal(0);

      const runs = vi.fn(() => {
        a();
        b();
      });
      effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      // Both signals change: effect should run exactly once per flush
      a(1);
      b(1);
      flush();

      expect(runs).toHaveBeenCalledTimes(2);
    });

    test("effect error recovery preserves dependency graph", () => {
      const data = signal(10);
      const shouldThrow = signal(false);
      let effectValue = 0;

      const cleanup = effect(() => {
        const value = data();
        if (shouldThrow()) throw new Error("boom");
        effectValue = value;
      });

      expect(effectValue).toBe(10);

      // shouldThrow change triggers effect re-run, which throws — from the
      // manual drain now, not the setter
      shouldThrow(true);
      expect(() => flush()).toThrow("boom");

      // Signal state unaffected by the error
      expect(data()).toBe(10);

      // Recover: setting shouldThrow to false triggers effect without error
      shouldThrow(false);
      flush();
      expect(effectValue).toBe(10);

      // After recovery, effect still tracks data
      data(30);
      flush();
      expect(effectValue).toBe(30);

      cleanup();
    });

    test("deeply nested effects accumulate without explicit cleanup", () => {
      const a = signal(1);
      const b = signal(10);
      const c = signal(100);
      const level3Count = vi.fn(() => {
        c();
      });

      effect(() => {
        a();
        effect(() => {
          b();
          effect(level3Count);
        });
      });

      expect(level3Count).toHaveBeenCalledTimes(1);

      // a change re-runs parent, creating new nested effects (old ones persist)
      a(2);
      flush();
      expect(level3Count).toHaveBeenCalledTimes(2); // new L3 created, old L3 not triggered (c unchanged)

      // c change triggers ALL L3 instances (old + new)
      c(200);
      flush();
      expect(level3Count).toHaveBeenCalledTimes(4); // 2 existing L3 effects each run
    });

    test("effect cleanup return value runs on re-execution and disposal", () => {
      const count = signal(0);
      const cleanupRuns = vi.fn(() => {});

      const cleanup = effect(() => {
        count();
        return cleanupRuns;
      });

      // Re-execution triggers cleanup
      count(1);
      flush();
      expect(cleanupRuns).toHaveBeenCalledTimes(1);

      // Disposal triggers cleanup
      cleanup();
      expect(cleanupRuns).toHaveBeenCalledTimes(2);
    });

    test("ignores non-function return values while capturing function returns as cleanup", () => {
      const count = signal(0);
      const fnCleanup = vi.fn(() => {});

      const stopValue = effect(() => {
        count();
        return "ignored";
      });
      const stopFn = effect(() => {
        count();
        return fnCleanup;
      });

      count(1); // Re-runs both effects
      flush();
      expect(fnCleanup).toHaveBeenCalledTimes(1);

      stopValue(); // Disposal of a value-returning effect performs no cleanup
      expect(fnCleanup).toHaveBeenCalledTimes(1);

      stopFn();
      expect(fnCleanup).toHaveBeenCalledTimes(2);
    });

    test("effect error during flush stops queue processing", () => {
      const a = signal(0);
      const b = signal(0);
      const effectAMock = vi.fn(() => {
        a();
      });
      const effectBMock = vi.fn(() => {
        b();
      });

      // Schedule both effects
      effect(effectAMock);
      const cleanupBad = effect(() => {
        if (a() > 0) throw new Error("flush error");
        a();
      });
      effect(effectBMock);

      effectBMock.mockClear();

      expect(effectAMock).toHaveBeenCalled();
      expect(effectBMock).not.toHaveBeenCalled();
      // The drain aborts at the thrower: the manual drain surfaces the throw,
      // the remaining queue (effectBMock) is not processed
      expect(() => {
        a(1);
        flush();
      }).toThrow("flush error");
      expect(effectBMock).not.toHaveBeenCalled();

      // After cleanup, the next drain processes the queue normally
      cleanupBad();
      b(1);
      flush();
      expect(effectBMock).toHaveBeenCalled();
    });

    test("disposes an effect whose first run throws", () => {
      const count = signal(0);
      const body = vi.fn(() => {
        count();
        throw new Error("first run");
      });

      expect(() => effect(body)).toThrow("first run");

      // Dep writes no longer re-throw or re-run: the effect was disposed before rethrowing
      count(1);
      expect(() => flush()).not.toThrow();
      expect(body).toHaveBeenCalledTimes(1);
    });

    test("scoped effect whose first run throws leaves no trace", () => {
      const count = signal(0);
      const body = vi.fn(() => {
        count();
        throw new Error("first run");
      });

      const dispose = scope(() => {
        try {
          effect(body);
        } catch {
          // Creation rethrew: the scope disposer was never registered
        }
      });

      // Dep writes never throw, scope disposal is safe, no zombie re-runs
      count(1);
      expect(() => flush()).not.toThrow();
      dispose();
      count(2);
      expect(() => flush()).not.toThrow();
      expect(body).toHaveBeenCalledTimes(1);
    });

    test("throws on a non-function effect callback", () => {
      expect(() => effect(null as unknown as () => unknown)).toThrow(
        "[core] effect: effectFn must be a function, received object",
      );
    });
  });
});
