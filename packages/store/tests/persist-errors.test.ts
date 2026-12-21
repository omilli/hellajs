import { describe, test, expect, vi } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { delay } from "@utils/test-helpers.js";
import { store, persistStore } from "@hellajs/store";
import { createAdaptor } from "./helpers";

describe("store", () => {
  describe("persist-errors", () => {
    test("clears storage, keeps initial state, and fires onError when deserialize throws", () => {
      const adaptor = createAdaptor("{corrupt");
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, {
        deserialize: () => {
          throw new Error("bad json");
        },
        onError,
      });

      expect(data.theme()).toBe("light");
      expect(adaptor.clear).toHaveBeenCalledTimes(1);
      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(true);
    });

    test("reports a serializer that throws on the hydrated shape without clearing storage", () => {
      const adaptor = createAdaptor('{"a":"text"}');
      const data = store({ a: 1 as number | string });
      const onError = vi.fn((error: unknown) => error);
      const handle = persistStore(data, adaptor, {
        serialize: (s) => {
          if (typeof s.a === "string") throw new Error("boom");
          return JSON.stringify(s);
        },
        onError,
      });

      expect(data.a()).toBe("text");
      expect(handle.hydrated()).toBe(true);
      expect(adaptor.clear).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "boom" }));

      // The failed baseline dedupes nothing, so the next change still persists
      data.a(2);
      flush();
      expect(adaptor.write).toHaveBeenCalledWith('{"a":2}');
    });

    test("reports a partialize that throws on the hydrated shape without clearing storage", () => {
      const adaptor = createAdaptor('{"a":"text"}');
      const data = store({ a: 1 as number | string });
      const onError = vi.fn((error: unknown) => error);
      const handle = persistStore(data, adaptor, {
        partialize: (s) => {
          if (typeof s.a === "string") throw new Error("nope");
          return s;
        },
        onError,
      });

      expect(data.a()).toBe("text");
      expect(handle.hydrated()).toBe(true);
      expect(adaptor.clear).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledWith(expect.objectContaining({ message: "nope" }));

      // The failed baseline dedupes nothing, so the next change still persists
      data.a(2);
      flush();
      expect(adaptor.write).toHaveBeenCalledWith('{"a":2}');
    });

    test("reports a read rejection via onError without clearing storage", async () => {
      const adaptor = Object.assign(createAdaptor(null), {
        read: vi.fn(() => Promise.reject(new Error("storage down"))),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(adaptor.clear).not.toHaveBeenCalled();
      expect(handle.hydrated()).toBe(true);
      await handle.ready;

      data.theme("dark");
      flush();
      expect(adaptor.write).toHaveBeenCalledWith('{"theme":"dark"}');
    });

    test("reports a write rejection via onError", async () => {
      const adaptor = Object.assign(createAdaptor('{"theme":"dark"}'), {
        write: vi.fn(() => Promise.reject(new Error("quota exceeded"))),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      persistStore(data, adaptor, { onError });

      data.theme("red");
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(1);
    });

    test("reports a clear rejection via onError during corrupt-state fallback", async () => {
      const adaptor = Object.assign(createAdaptor("{corrupt"), {
        clear: vi.fn(() => Promise.reject(new Error("clear failed"))),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(2);
      expect(handle.hydrated()).toBe(true);
    });

    test("reports a synchronously throwing read via onError without throwing", async () => {
      const adaptor = Object.assign(createAdaptor(null), {
        read: vi.fn(() => {
          throw new Error("storage down");
        }),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });
      await handle.ready;

      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(true);
    });

    test("reports a synchronously throwing initial write via onError", () => {
      const adaptor = Object.assign(createAdaptor(null), {
        write: vi.fn(() => {
          throw new Error("quota exceeded");
        }),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(true);
    });

    test("routes a synchronously throwing post-hydration write to onError, not the store write", () => {
      const adaptor = Object.assign(createAdaptor('{"theme":"dark"}'), {
        write: vi.fn(() => {
          throw new Error("quota exceeded");
        }),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      persistStore(data, adaptor, { onError });

      data.theme("red");
      flush();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(data.theme()).toBe("red");
    });

    test("reports a synchronously throwing clear via onError during corrupt-state fallback", () => {
      // post auto-add, shape-drifted state materializes; only deserialize-throwing raw is corrupt
      const adaptor = Object.assign(createAdaptor("not json"), {
        clear: vi.fn(() => {
          throw new Error("clear failed");
        }),
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });

      expect(onError).toHaveBeenCalledTimes(2);
      expect(handle.hydrated()).toBe(true);
    });
  });
});
