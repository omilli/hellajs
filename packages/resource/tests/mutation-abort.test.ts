import { describe, test, expect, vi, beforeEach } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";
import { expectAbortError } from "./helpers";

describe("resource", () => {
  beforeEach(() => {
    resetTestState();
  });

  describe("mutation abort", () => {
    test.each([
      [
        "a timeout",
        () => resource(() => new Promise<string>(() => {}), { timeout: 30 }),
        undefined,
      ],
      [
        "an external signal",
        () => {
          const controller = new AbortController();
          setTimeout(() => controller.abort(), 10);
          return resource(() => new Promise<string>(() => {}), { abortSignal: controller.signal });
        },
        undefined,
      ],
      [
        "abort()",
        () => resource(() => new Promise<string>(() => {})),
        (r: { abort: () => void }) => r.abort(),
      ],
    ])(
      "clears the flags and stays idle when a mutation is aborted by %s",
      async (_, create, abort) => {
        const r = create();

        const mutation = r.mutate("input");
        await delay(1);
        abort?.(r);

        await expectAbortError(mutation);
        expect(r.isFetching()).toBe(false);
        expect(r.isLoading()).toBe(false);
        expect(r.error()).toBeUndefined();
        expect(r.status()).toBe("idle");
      },
    );

    test("onSettled is not called when mutation is aborted after onMutate ran", async () => {
      const promise = new Promise<string>(() => {});
      const onMutate = vi.fn(() => "context");
      const onSettled = vi.fn(() => {});

      const r = resource(() => promise, { onMutate, onSettled });

      const mutationPromise = r.mutate("test");
      await delay(1);

      r.abort();

      await expectAbortError(mutationPromise);

      expect(onMutate).toHaveBeenCalledTimes(1);
      expect(onSettled).toHaveBeenCalledTimes(0);
    });

    test("rejects with AbortError when the external signal is already aborted", async () => {
      const controller = new AbortController();
      controller.abort();

      const r = resource(() => delay("response", 10), { abortSignal: controller.signal });

      await expectAbortError(r.mutate("test"));
    });

    test("aborts during a mutation retry delay without settling", async () => {
      const fetcher = vi.fn(() => Promise.reject(new Error("x")));
      const onSettled = vi.fn(() => {});
      const r = resource(fetcher, { retry: 10, retryDelay: 1000, onSettled });

      const mutation = r.mutate("input");
      await delay(10);
      r.abort();

      await expectAbortError(mutation);

      expect(fetcher).toHaveBeenCalledTimes(1);
      expect(onSettled).toHaveBeenCalledTimes(0);
      expect(r.isFetching()).toBe(false);
      expect(r.isLoading()).toBe(false);
      expect(r.status()).toBe("idle");
    });
  });
});
