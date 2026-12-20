import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { signal, effect } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";

describe("resource", () => {
  describe("keepPreviousData", () => {
    beforeEach(() => {
      resetTestState();
    });

    test("keeps previous data visible during a key-change fetch window by default", async () => {
      const userId = signal(1);
      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }, 30));
      const r = resource(fetcher, { key: userId, refetchOnKeyChange: true });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      userId(2);
      await delay(10); // mid-window: User 2 fetch still in flight
      expect(r.data()?.name).toBe("User 1");
      expect(r.isLoading()).toBe(false);
      expect(r.isFetching()).toBe(true);

      await delay(50);
      expect(r.data()?.name).toBe("User 2");
      cleanup?.();
    });

    test("clears data to a loading window on key change when false", async () => {
      const userId = signal(1);
      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }, 30));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
        keepPreviousData: false,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      userId(2);
      await delay(10); // mid-window: cleared while User 2 fetches
      expect(r.data()).toBeUndefined();
      expect(r.isLoading()).toBe(true);
      expect(r.status()).toBe("loading");

      await delay(50);
      expect(r.data()?.name).toBe("User 2");
      expect(r.status()).toBe("success");
      cleanup?.();
    });

    test("does not re-apply initialData when clearing on key change", async () => {
      const userId = signal(1);
      const initialUser = { id: 0, name: "Initial" };
      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }, 30));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
        keepPreviousData: false,
        initialData: initialUser,
      });

      const cleanup = effect(() => {
        r.status();
      });

      expect(r.data()).toBe(initialUser);
      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      userId(2);
      await delay(10);
      expect(r.data()).toBeUndefined(); // cleared, not restored to initialData
      expect(r.isLoading()).toBe(true);

      await delay(50);
      expect(r.data()?.name).toBe("User 2");
      cleanup?.();
    });

    test("does not clear data when enabled flips with an unchanged key", async () => {
      const userId = signal(1);
      const enabled = signal(false);
      const fetcher = vi.fn((id: number) => delay({ id, name: `User ${id}` }, 30));
      const r = resource(fetcher, {
        key: userId,
        refetchOnKeyChange: true,
        keepPreviousData: false,
        enabled,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(fetcher).toHaveBeenCalledTimes(0);

      enabled(true);
      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      enabled(false);
      await delay(10);
      enabled(true); // re-runs the effect, key unchanged
      await delay(10);
      expect(fetcher).toHaveBeenCalledTimes(2);
      expect(r.data()?.name).toBe("User 1");
      expect(r.isLoading()).toBe(false);
      cleanup?.();
    });

    test("keeps data on an enabled flip when an object key rebuilds with the same shape", async () => {
      const id = signal(1);
      const enabled = signal(true);
      const fetcher = vi.fn((k: { id: number }) => delay({ id: k.id, name: `User ${k.id}` }, 30));
      const r = resource(fetcher, {
        key: () => ({ id: id() }), // a fresh object every evaluation, same shape
        refetchOnKeyChange: true,
        keepPreviousData: false,
        enabled,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      enabled(false);
      await delay(5);
      enabled(true); // re-runs the effect, key structurally unchanged
      await delay(5);
      expect(r.data()?.name).toBe("User 1");
      expect(r.isLoading()).toBe(false);
      expect(r.isFetching()).toBe(true); // background refetch in flight
      expect(r.status()).toBe("success");
      cleanup?.();
    });

    test("clears data when an object key changes shape", async () => {
      const id = signal(1);
      const fetcher = vi.fn((k: { id: number }) => delay({ id: k.id, name: `User ${k.id}` }, 30));
      const r = resource(fetcher, {
        key: () => ({ id: id() }),
        refetchOnKeyChange: true,
        keepPreviousData: false,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      id(2); // a real key change
      await delay(10); // mid-window: cleared while User 2 fetches
      expect(r.data()).toBeUndefined();
      expect(r.isLoading()).toBe(true);
      expect(r.status()).toBe("loading");

      await delay(50);
      expect(r.data()?.name).toBe("User 2");
      cleanup?.();
    });

    test("treats a rebuilt array key with the same elements as unchanged", async () => {
      const a = signal(1);
      const b = signal(2);
      const enabled = signal(true);
      const fetcher = vi.fn(([first]: number[]) => delay({ id: first, name: `User ${first}` }, 30));
      const r = resource(fetcher, {
        key: () => [a(), b()], // a fresh array every evaluation, same elements
        refetchOnKeyChange: true,
        keepPreviousData: false,
        enabled,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      enabled(false);
      await delay(5);
      enabled(true);
      await delay(5);
      expect(r.data()?.name).toBe("User 1");
      expect(fetcher).toHaveBeenCalledTimes(2); // background refetch happened
      cleanup?.();
    });

    test("still clears for a reference-keyed key that rebuilds", async () => {
      const enabled = signal(true);
      const fetcher = vi.fn((k: Map<string, number>) => {
        const id = k.get("id");
        return delay({ id, name: `User ${id}` }, 30);
      });
      const r = resource(fetcher, {
        key: () => new Map([["id", 1]]), // a fresh reference every evaluation
        refetchOnKeyChange: true,
        keepPreviousData: false,
        enabled,
      });

      const cleanup = effect(() => {
        r.status();
      });

      await delay(50);
      expect(r.data()?.name).toBe("User 1");

      enabled(false);
      await delay(5);
      enabled(true); // rebuilt reference: a key change
      await delay(5);
      expect(r.data()).toBeUndefined();
      expect(r.isLoading()).toBe(true);

      await delay(50);
      expect(r.data()?.name).toBe("User 1");
      cleanup?.();
    });
  });
});
