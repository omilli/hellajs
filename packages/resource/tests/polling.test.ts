import { describe, test, expect, beforeEach, afterEach, vi } from "vite-plus/test";
import { signal } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";
import {
  countingFetcher,
  disposeTracked,
  restoreVisibility,
  setVisibility,
  track,
  trackStatus,
} from "./helpers";

describe("resource", () => {
  describe("polling", () => {
    let originalVisibility: string;

    beforeEach(() => {
      resetTestState();
      originalVisibility = document.visibilityState;
    });

    afterEach(() => {
      restoreVisibility(originalVisibility);
    });
    afterEach(disposeTracked);

    test("polls at interval with refetchOnKeyChange", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 30,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(100);

      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    test("polls without refetchOnKeyChange", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 30,
        }),
      );

      trackStatus(r);
      await delay(100);

      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    test("restarts polling after reset", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(50);
      r.reset();
      const countAfterReset = fetcher.mock.calls.length;

      await delay(50);
      expect(fetcher.mock.calls.length).toBeGreaterThan(countAfterReset);
    });

    test("dynamic interval based on data", async () => {
      let dataCount = 0;
      const fetcher = vi.fn(() =>
        delay(5).then(() => ({ status: dataCount++ > 0 ? "healthy" : "unhealthy" })),
      );
      const r = track(
        resource(fetcher, {
          refetchInterval: (data) => (!data ? 20 : data.status === "unhealthy" ? 20 : 100),
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(60);

      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    test("passes seeded initialData to the arm-time dynamic interval evaluation", () => {
      const armTimeArgs: Array<string | undefined> = [];
      track(
        resource(() => delay(5).then(() => "fetched"), {
          initialData: "seeded",
          refetchInterval: (data) => {
            armTimeArgs.push(data);
            return false;
          },
        }),
      );

      expect(armTimeArgs).toEqual(["seeded"]);
    });

    test("stops polling when the dynamic interval returns false", async () => {
      const interval = vi
        .fn<(data: number | undefined) => number | false>()
        .mockReturnValueOnce(20)
        .mockReturnValueOnce(20)
        .mockReturnValue(false);
      const fetcher = vi.fn(async () => 1);
      track(resource(fetcher, { refetchInterval: interval }));

      await delay(120);

      expect(interval).toHaveBeenCalledTimes(3);
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test.each([false, 0])("refetchInterval %p disables polling", async (value) => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: value as false | 0,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(80);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("respects enabled: false", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
          enabled: false,
        }),
      );

      trackStatus(r);
      await delay(80);

      expect(fetcher).toHaveBeenCalledTimes(0);
    });

    test("pauses when hidden, resumes when visible", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(50);
      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(1);

      setVisibility("hidden");
      const countWhenHidden = fetcher.mock.calls.length;
      await delay(60);
      expect(fetcher.mock.calls.length).toBe(countWhenHidden);

      setVisibility("visible");
      await delay(50);
      expect(fetcher.mock.calls.length).toBeGreaterThan(countWhenHidden);
    });

    test("continues polling in background when enabled", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchIntervalInBackground: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(50);

      setVisibility("hidden");
      const countWhenHidden = fetcher.mock.calls.length;
      await delay(70);
      expect(fetcher.mock.calls.length).toBeGreaterThan(countWhenHidden);
    });

    test("arms polling when enabled getter flips true", async () => {
      const flag = signal(false);
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
          enabled: flag,
        }),
      );

      trackStatus(r);
      await delay(40);
      expect(fetcher.mock.calls.length).toBe(0);

      flag(true);
      await delay(200);

      // 1 auto-fetch on flip + multiple interval ticks — pre-fix this was exactly 1.
      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(4);
    });

    test("arms polling when enabled getter flips true without refetchOnKeyChange", async () => {
      const flag = signal(false);
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          enabled: flag,
        }),
      );

      trackStatus(r);
      await delay(40);
      expect(fetcher.mock.calls.length).toBe(0);

      flag(true);
      await delay(100);

      // Interval ticks only — no auto-fetch without refetchOnKeyChange.
      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(2);
    });

    test("does not reset polling cadence on key change", async () => {
      const keySignal = signal("a");
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
          key: keySignal,
        }),
      );

      trackStatus(r);
      await delay(40);
      keySignal("b"); // mid-window key change; cadence restart would lose ticks
      await delay(160);

      // ~10 interval slots at 20ms + 1 extra from the key-change fetch.
      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(8);
    });

    test("polling stays stopped after abort()", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchInterval: 20,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(50);
      expect(fetcher.mock.calls.length).toBeGreaterThanOrEqual(1);

      r.abort();
      const countAfterAbort = fetcher.mock.calls.length;
      await delay(80);
      expect(fetcher.mock.calls.length).toBe(countAfterAbort);
    });

    // Only the one pending tick may be cleared: a cleanup chained per tick calls
    // clearTimeout once for every elapsed tick.
    const clearedTimersOnDispose = (r: { dispose: () => void }) => {
      const clearSpy = vi.spyOn(globalThis, "clearTimeout");
      try {
        r.dispose();
        return clearSpy.mock.calls.length;
      } finally {
        clearSpy.mockRestore();
      }
    };

    test("clears one pending timer after many ticks", async () => {
      const fetcher = countingFetcher();
      const r = track(resource(fetcher, { refetchInterval: 5 }));

      await delay(70); // > 5 ticks at 5ms
      expect(fetcher.mock.calls.length).toBeGreaterThan(5);
      expect(clearedTimersOnDispose(r)).toBe(1);
    });

    test("re-arms after reset with a single pending timer", async () => {
      const fetcher = countingFetcher();
      const r = track(resource(fetcher, { refetchInterval: 5 }));

      await delay(70); // > 5 ticks at 5ms
      r.reset();
      await delay(70); // > 5 ticks after the re-arm
      expect(fetcher.mock.calls.length).toBeGreaterThan(5);
      expect(clearedTimersOnDispose(r)).toBe(1);
    });
  });
});
