import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";
import { countingFetcher, disposeTracked, track } from "./helpers";

describe("resource", () => {
  describe("refetchOnReconnect", () => {
    beforeEach(() => {
      resetTestState();
    });

    afterEach(disposeTracked);

    test("refetches when coming back online", async () => {
      const fetcher = countingFetcher(0);
      const r = track(
        resource(fetcher, {
          refetchOnReconnect: true,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()).toBe("data-1");

      // Simulate going online
      window.dispatchEvent(new Event("online"));

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()).toBe("data-2");
    });

    test("does not refetch when disabled", async () => {
      const fetcher = countingFetcher(0);
      track(
        resource(fetcher, {
          refetchOnReconnect: false,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);

      // Simulate going online
      window.dispatchEvent(new Event("online"));

      await delay(20);

      // Should not refetch
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("dispose cleans up reconnect listener", async () => {
      const fetcher = countingFetcher(0);
      const r = track(
        resource(fetcher, {
          refetchOnReconnect: true,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);
      r.dispose();

      // Simulate going online after dispose
      window.dispatchEvent(new Event("online"));

      await delay(20);

      // Should not refetch after dispose
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("stops refetching on abort", async () => {
      const fetcher = countingFetcher(0);
      const r = track(
        resource(fetcher, {
          refetchOnReconnect: true,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);

      r.abort();

      window.dispatchEvent(new Event("online"));
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("stops refetching on reset", async () => {
      const fetcher = countingFetcher(0);
      const r = track(
        resource(fetcher, {
          refetchOnReconnect: true,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);

      r.reset();

      window.dispatchEvent(new Event("online"));
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("does not refetch on an offline event", async () => {
      const fetcher = countingFetcher(0);
      track(
        resource(fetcher, {
          refetchOnReconnect: true,
          refetchOnKeyChange: true,
        }),
      );

      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);

      window.dispatchEvent(new Event("offline"));
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    test("works without refetchOnKeyChange (manual trigger + reconnect)", async () => {
      const fetcher = countingFetcher(0);
      const r = track(
        resource(fetcher, {
          refetchOnReconnect: true,
        }),
      );

      // No auto-fetch, must trigger manually
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(0);

      // Manual fetch
      r.fetch({ force: true });
      await delay(20);
      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(r.data()).toBe("data-1");

      // Reconnect triggers refetch
      window.dispatchEvent(new Event("online"));
      await delay(20);

      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()).toBe("data-2");
    });
  });
});
