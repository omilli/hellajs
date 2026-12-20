import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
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
  describe("focus", () => {
    let originalVisibility: string;

    beforeEach(() => {
      resetTestState();
      originalVisibility = document.visibilityState;
    });

    afterEach(() => {
      restoreVisibility(originalVisibility);
    });
    afterEach(disposeTracked);

    test("refetches when tab becomes visible", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      // Simulate tab hidden then visible
      setVisibility("hidden");
      setVisibility("visible");

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("refetches on window focus event", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      window.dispatchEvent(new Event("focus"));

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("deduplicates back-to-back visibility and focus triggers", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      // Tab return fires both events in the same tick - dedup absorbs the duplicate
      setVisibility("visible");
      window.dispatchEvent(new Event("focus"));

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("does not refetch when disabled", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: false,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      setVisibility("hidden");
      setVisibility("visible");

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("stops refetching on dispose", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      r.dispose();

      setVisibility("hidden");
      setVisibility("visible");

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("does not refetch on focus after dispose", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      r.dispose();

      window.dispatchEvent(new Event("focus"));

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("stops refetching on abort", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);

      r.abort();

      setVisibility("hidden");
      setVisibility("visible");
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("stops refetching on reset", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);

      r.reset();

      setVisibility("hidden");
      setVisibility("visible");
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("does not refetch when hidden (only on visible)", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      // Just hidden - should not refetch
      setVisibility("hidden");
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("refetchOnWindowFocus triggers even without auto-fetch enabled", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
        }),
      );

      trackStatus(r);
      await delay(20);

      // No auto, so no fetch yet
      expect(fetcher).toHaveBeenCalledTimes(0);

      // Manual trigger
      r.fetch({ force: true });
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      setVisibility("hidden");
      setVisibility("visible");

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    test("respects enabled: false", async () => {
      const fetcher = countingFetcher();
      const r = track(
        resource(fetcher, {
          refetchOnWindowFocus: true,
          refetchOnKeyChange: true,
          enabled: false,
        }),
      );

      trackStatus(r);
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(0);

      setVisibility("hidden");
      setVisibility("visible");

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(0);
    });
  });
});
