import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { resource, resourceCache } from "@hellajs/resource";

describe("resource", () => {
  describe("cache isolation", () => {
    const cached = async <T>(fetcher: (key: string) => Promise<T>, key: string) => {
      const r = resource(fetcher, { key: () => key, cacheTime: 60000 });
      r.fetch({ force: true });
      await delay(20);
      return r;
    };

    beforeEach(() => {
      resetTestState();
    });

    test("different fetchers with same key do not collide", async () => {
      const userFetcher = (id: string) => delay({ type: "user", id }, 5);
      const postsFetcher = (id: string) => delay({ type: "posts", id }, 5);

      const userResource = await cached(userFetcher, "1");
      const postsResource = await cached(postsFetcher, "1");

      expect(userResource.data()).toEqual({ type: "user", id: "1" });
      expect(postsResource.data()).toEqual({ type: "posts", id: "1" });
    });

    test("same fetcher with same key shares cache", async () => {
      const sharedFetcher = vi.fn((key: string) =>
        delay({ key, count: sharedFetcher.mock.calls.length }, 5),
      );

      await cached(sharedFetcher, "shared");
      const r2 = resource(sharedFetcher, { key: () => "shared", cacheTime: 60000 });

      // Second resource hits cache because same fetcher + same key
      r2.fetch();
      await delay(20);

      expect(sharedFetcher).toHaveBeenCalledTimes(1);
      expect(r2.data()).toEqual({ key: "shared", count: 1 });
    });

    test("cache hit does not overwrite data from another resource", async () => {
      const userFetcher = () => delay({ name: "John" }, 5);
      const postsFetcher = () => delay([{ title: "Hello" }], 5);

      const userResource = await cached(userFetcher, "same-key");
      const postsResource = await cached(postsFetcher, "same-key");

      // User data is still intact, not overwritten by posts
      userResource.fetch();
      expect(userResource.data()).toEqual({ name: "John" });

      // Posts data is also correct
      postsResource.fetch();
      expect(postsResource.data()).toEqual([{ title: "Hello" }]);
    });

    test("resourceCache.get finds entries across all scopes", async () => {
      const fetcher = () => delay("resource-data", 5);
      await cached(fetcher, "find-me");

      expect(resourceCache.get<string>("find-me")).toBe("resource-data");
    });

    test("resourceCache.invalidateByPrefix works across all scopes", async () => {
      const fetcherA = () => delay("a", 5);
      const fetcherB = () => delay("b", 5);

      await cached(fetcherA, "user:1:profile");
      await cached(fetcherB, "user:1:posts");

      const count = resourceCache.invalidateByPrefix("user:1:");
      expect(count).toBe(2);
      expect(resourceCache.map.size).toBe(0);
    });

    test("resourceCache.invalidateAll clears all scopes", async () => {
      const fetcherA = () => delay("a", 5);
      const fetcherB = () => delay("b", 5);

      await cached(fetcherA, "key-a");
      await cached(fetcherB, "key-b");

      const count = resourceCache.invalidateAll();
      expect(count).toBe(2);
      expect(resourceCache.map.size).toBe(0);
    });

    test("resourceCache.map.size reflects total entries across scopes", async () => {
      const fetcherA = () => delay("a", 5);
      const fetcherB = () => delay("b", 5);

      await cached(fetcherA, "k1");
      expect(resourceCache.map.size).toBe(1);

      await cached(fetcherB, "k2");
      expect(resourceCache.map.size).toBe(2);
    });

    test("resourceCache.set writes to public scope separate from resource scopes", () => {
      resourceCache.set("manual-key", { manual: true }, 60000);

      expect(resourceCache.get<{ manual: boolean }>("manual-key")).toEqual({ manual: true });
      expect(resourceCache.map.size).toBe(1);
    });

    test("resourceCache.set and resource cache do not collide on same key", async () => {
      resourceCache.set("shared", "manual-data", 60000);

      const fetcher = () => delay("resource-data", 5);
      const r = await cached(fetcher, "shared");

      // Resource data does not overwrite manual data
      expect(r.data()).toBe("resource-data");

      // Both entries coexist in different scopes
      expect(resourceCache.map.size).toBe(2);
    });

    test("invalidate removes entries across all scopes with same key", async () => {
      const fetcherA = () => delay("a", 5);
      const fetcherB = () => delay("b", 5);

      await cached(fetcherA, "dup");
      await cached(fetcherB, "dup");

      // Invalidate by key removes from all scopes
      resourceCache.invalidate("dup");
      expect(resourceCache.map.size).toBe(0);
    });

    test("map.get finds entries across all scopes", async () => {
      const fetcher = () => delay({ value: 42 }, 5);
      await cached(fetcher, "test-key");

      const entry = resourceCache.map.get("test-key");
      expect(entry?.data).toEqual({ value: 42 });
    });

    test("map.has checks across all scopes", async () => {
      const fetcher = () => delay("data", 5);
      const r = resource(fetcher, { key: () => "exists", cacheTime: 60000 });

      expect(resourceCache.map.has("exists")).toBe(false);

      r.fetch({ force: true });
      await delay(20);

      expect(resourceCache.map.has("exists")).toBe(true);
    });
  });
});
