import { describe, test, expect, beforeEach, vi } from "vite-plus/test";
import { effect, flush } from "@hellajs/core";
import { delay, resetTestState } from "@utils/test-helpers.js";
import { store, persistStore } from "@hellajs/store";
import { createAdaptor, withoutWindow } from "./helpers";

const deferredAdaptor = () => {
  let resolveRead!: (value: string | null) => void;
  let rejectRead!: (error: unknown) => void;
  const promise = new Promise<string | null>((resolve, reject) => {
    resolveRead = resolve;
    rejectRead = reject;
  });
  const read = vi.fn(() => promise);
  const write = vi.fn(() => {});
  const clear = vi.fn(() => {});
  return { read, write, clear, resolveRead, rejectRead };
};

describe("store", () => {
  describe("persist", () => {
    beforeEach(() => {
      resetTestState();
    });

    test("applies persisted state synchronously before persistStore returns", () => {
      const adaptor = createAdaptor('{"theme":"dark","fontSize":14}');
      const data = store({ theme: "light", fontSize: 12 });
      const handle = persistStore(data, adaptor);

      expect(data.theme()).toBe("dark");
      expect(data.fontSize()).toBe(14);
      expect(handle.hydrated()).toBe(true);
    });

    test("flips hydrated reactively when an async read resolves and applies the state", async () => {
      const { read, write, clear, resolveRead } = deferredAdaptor();
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear });

      const reads = vi.fn(handle.hydrated);
      effect(reads);
      expect(reads).toHaveBeenCalledTimes(1);

      resolveRead('{"theme":"dark"}');
      await delay(0);

      expect(reads).toHaveBeenCalledTimes(2);
      expect(data.theme()).toBe("dark");
      expect(handle.hydrated()).toBe(true);
    });

    test("persists the initial state once when storage is empty", () => {
      const adaptor = createAdaptor(null);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor);

      expect(adaptor.write).toHaveBeenCalledTimes(1);
      expect(adaptor.write).toHaveBeenCalledWith('{"theme":"light"}');
      expect(handle.hydrated()).toBe(true);
    });

    test("skips persisted state when a projected key was written before an async read resolves", async () => {
      const { read, write, clear, resolveRead } = deferredAdaptor();
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear });

      data.theme("dark");
      resolveRead('{"theme":"blue"}');
      await delay(0);

      expect(data.theme()).toBe("dark");
      expect(handle.hydrated()).toBe(true);
      expect(write).not.toHaveBeenCalled();

      data.theme("red");
      flush();
      expect(write).toHaveBeenCalledWith('{"theme":"red"}');
    });

    test("applies persisted state when a non-projected key was written before the read resolves", async () => {
      const { read, write, clear, resolveRead } = deferredAdaptor();
      const data = store({ theme: "light", session: "abc" });
      const handle = persistStore(
        data,
        { read, write, clear },
        {
          partialize: (s) => ({ theme: s.theme }),
        },
      );

      data.session("xyz");
      resolveRead('{"theme":"dark"}');
      await delay(0);

      expect(data.theme()).toBe("dark");
      expect(data.session()).toBe("xyz");
      expect(handle.hydrated()).toBe(true);
      expect(write).not.toHaveBeenCalled();
    });

    test("writes through on every post-hydration change", () => {
      const adaptor = createAdaptor('{"theme":"dark"}');
      const data = store({ theme: "light" });
      persistStore(data, adaptor);

      data.theme("blue");
      flush();
      expect(adaptor.write).toHaveBeenCalledWith('{"theme":"blue"}');
    });

    test("skips adaptor write when a change leaves the persisted projection unchanged", () => {
      const adaptor = createAdaptor('{"theme":"dark"}');
      const data = store({ theme: "light", session: "abc" });
      persistStore(data, adaptor, {
        partialize: (s) => ({ theme: s.theme }),
      });

      data.session("xyz");
      flush();
      expect(adaptor.write).not.toHaveBeenCalled();
    });

    test("persists only the partialized projection", () => {
      const adaptor = createAdaptor(null);
      const data = store({ theme: "light", session: "abc" });
      persistStore(data, adaptor, {
        partialize: (s) => ({ theme: s.theme }),
      });

      data.theme("dark");
      flush();
      expect(adaptor.write.mock.calls.at(-1)).toEqual(['{"theme":"dark"}']);
    });

    test("uses custom serialize and deserialize on both directions", () => {
      const adaptor = createAdaptor("theme=dark");
      const serialize = vi.fn((state: { theme?: string }) => `theme=${state.theme}`);
      const deserialize = vi.fn((raw: string) => ({ theme: raw.slice(6) }));
      const data = store({ theme: "light" });
      persistStore(data, adaptor, { serialize, deserialize });

      expect(deserialize).toHaveBeenCalledWith("theme=dark");
      expect(data.theme()).toBe("dark");

      data.theme("blue");
      flush();
      expect(serialize.mock.calls.at(-1)).toEqual([{ theme: "blue" }]);
      expect(adaptor.write.mock.calls.at(-1)).toEqual(["theme=blue"]);
    });

    test("materializes stored keys beyond the initial shape on hydration", () => {
      const adaptor = createAdaptor('{"gone":true,"theme":"dark"}');
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor, { onError });
      flush();

      expect(data.theme()).toBe("dark");
      // gone materialized through $update(); its type is not on data's shape
      expect(data.$snapshot() as Record<string, unknown>).toEqual({ theme: "dark", gone: true });
      expect(adaptor.clear).not.toHaveBeenCalled();
      expect(onError).not.toHaveBeenCalled();
      expect(adaptor.write).not.toHaveBeenCalled();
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
      const read = vi.fn(() => Promise.reject(new Error("storage down")));
      const write = vi.fn(() => {});
      const clear = vi.fn(() => {});
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(clear).not.toHaveBeenCalled();
      expect(handle.hydrated()).toBe(true);
      await handle.ready;

      data.theme("dark");
      flush();
      expect(write).toHaveBeenCalledWith('{"theme":"dark"}');
    });

    test("reports a write rejection via onError", async () => {
      const read = vi.fn(() => '{"theme":"dark"}');
      const write = vi.fn(() => Promise.reject(new Error("quota exceeded")));
      const clear = vi.fn(() => {});
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      persistStore(data, { read, write, clear }, { onError });

      data.theme("red");
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(1);
    });

    test("reports a clear rejection via onError during corrupt-state fallback", async () => {
      const read = vi.fn(() => "{corrupt");
      const write = vi.fn(() => {});
      const clear = vi.fn(() => Promise.reject(new Error("clear failed")));
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(2);
      expect(handle.hydrated()).toBe(true);
    });

    test("reports a synchronously throwing read via onError without throwing", async () => {
      const read = vi.fn(() => {
        throw new Error("storage down");
      });
      const write = vi.fn(() => {});
      const clear = vi.fn(() => {});
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });
      await handle.ready;

      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(true);
    });

    test("reports a synchronously throwing initial write via onError", () => {
      const read = vi.fn(() => null);
      const write = vi.fn(() => {
        throw new Error("quota exceeded");
      });
      const clear = vi.fn(() => {});
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });

      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(true);
    });

    test("routes a synchronously throwing post-hydration write to onError, not the store write", () => {
      const read = vi.fn(() => '{"theme":"dark"}');
      const write = vi.fn(() => {
        throw new Error("quota exceeded");
      });
      const clear = vi.fn(() => {});
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      persistStore(data, { read, write, clear }, { onError });

      data.theme("red");
      flush();
      expect(onError).toHaveBeenCalledTimes(1);
      expect(data.theme()).toBe("red");
    });

    test("reports a synchronously throwing clear via onError during corrupt-state fallback", () => {
      // post auto-add, shape-drifted state materializes; only deserialize-throwing raw is corrupt
      const read = vi.fn(() => "not json");
      const write = vi.fn(() => {});
      const clear = vi.fn(() => {
        throw new Error("clear failed");
      });
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });

      expect(onError).toHaveBeenCalledTimes(2);
      expect(handle.hydrated()).toBe(true);
    });

    test("coalesces rapid writes into one storage write under debounce", async () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 20 });
      try {
        data.count(1);
        data.count(2);
        flush();
        expect(adaptor.write).not.toHaveBeenCalled();

        await delay(30);
        expect(adaptor.write).toHaveBeenCalledTimes(1);
        expect(adaptor.write).toHaveBeenCalledWith('{"count":2}');
      } finally {
        handle.dispose();
      }
    });

    test("flushes a pending debounced write on pagehide", () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 100 });
      try {
        data.count(1);
        flush(); // drain arms the debounced write before pagehide flushes it
        expect(adaptor.write).not.toHaveBeenCalled();

        window.dispatchEvent(new Event("pagehide"));
        expect(adaptor.write).toHaveBeenCalledTimes(1);
        expect(adaptor.write).toHaveBeenCalledWith('{"count":1}');
      } finally {
        handle.dispose();
      }
    });

    test("writes nothing on pagehide when no debounced write is pending", () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 10 });
      window.dispatchEvent(new Event("pagehide"));
      handle.dispose();
      expect(adaptor.write).not.toHaveBeenCalled();
    });

    test("stops write-through after dispose", async () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 10 });

      data.count(1);
      handle.dispose();
      await delay(30);
      expect(adaptor.write).not.toHaveBeenCalled();

      data.count(2);
      await delay(30);
      expect(adaptor.write).not.toHaveBeenCalled();
    });

    test("abandons hydration when a disposed handle's async read rejects", async () => {
      const { read, write, clear, rejectRead } = deferredAdaptor();
      const onError = vi.fn((error: unknown) => error);
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear }, { onError });

      const onReady = vi.fn(() => {});
      handle.ready.then(onReady);
      handle.dispose();
      rejectRead(new Error("storage down"));
      await delay(0);

      expect(onError).toHaveBeenCalledTimes(1);
      expect(handle.hydrated()).toBe(false);
      expect(onReady).not.toHaveBeenCalled();
    });

    test("resolves ready after hydration settles", async () => {
      const { read, write, clear, resolveRead } = deferredAdaptor();
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear });

      const onReady = vi.fn(() => {});
      handle.ready.then(onReady);
      expect(onReady).not.toHaveBeenCalled();

      resolveRead('{"theme":"dark"}');
      await handle.ready;
      expect(onReady).toHaveBeenCalledTimes(1);
      expect(data.theme()).toBe("dark");
    });

    test("runs store middleware on hydration apply", () => {
      const adaptor = createAdaptor('{"name":"  Jane  "}');
      const data = store(
        { name: "" },
        {
          middleware: { name: (v: string) => v.trim() },
        },
      );
      persistStore(data, adaptor);

      expect(data.name()).toBe("Jane");
    });

    test("is inert without window", async () => {
      const adaptor = createAdaptor('{"theme":"dark"}');
      await withoutWindow(async () => {
        const data = store({ theme: "light" });
        const handle = persistStore(data, adaptor);

        expect(adaptor.read).not.toHaveBeenCalled();
        expect(adaptor.write).not.toHaveBeenCalled();
        expect(handle.hydrated()).toBe(true);
        await handle.ready;
        expect(handle.hydrated()).toBe(true);

        handle.dispose();
        // noop — verifies the SSR branch's noop does not throw
      });
    });

    test("resets a pending debounce window on a later change and writes the latest value once", async () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 80 });
      try {
        data.count(1);
        flush();
        await delay(40);
        data.count(2);
        flush();
        await delay(60);
        // 100 ms after the first write: past its original window, inside the reset one
        expect(adaptor.write).not.toHaveBeenCalled();
        await delay(60);
        expect(adaptor.write).toHaveBeenCalledTimes(1);
        expect(adaptor.write).toHaveBeenCalledWith('{"count":2}');
      } finally {
        handle.dispose();
      }
    });

    test("ignores a read that resolves after dispose", async () => {
      const { read, write, clear, resolveRead } = deferredAdaptor();
      const data = store({ theme: "light" });
      const handle = persistStore(data, { read, write, clear });
      handle.dispose();
      resolveRead('{"theme":"dark"}');
      await delay(0);
      expect(data.theme()).toBe("light");
      expect(handle.hydrated()).toBe(false);
      const settled = vi.fn(() => {});
      handle.ready.then(settled);
      await delay(0);
      expect(settled).not.toHaveBeenCalled();
    });

    test("persists the initial state once when an async read resolves empty", async () => {
      const adaptor = Object.assign(createAdaptor(null), {
        read: vi.fn(() => Promise.resolve(null)),
      });
      const data = store({ theme: "light" });
      const handle = persistStore(data, adaptor);
      expect(handle.hydrated()).toBe(false);
      expect(adaptor.write).not.toHaveBeenCalled();
      await handle.ready;
      expect(adaptor.write).toHaveBeenCalledTimes(1);
      expect(adaptor.write).toHaveBeenCalledWith('{"theme":"light"}');
      expect(handle.hydrated()).toBe(true);
    });

    test("removes the pagehide listener it added on dispose", () => {
      const add = vi.spyOn(window, "addEventListener");
      const remove = vi.spyOn(window, "removeEventListener");
      try {
        const adaptor = createAdaptor('{"count":0}');
        const data = store({ count: 0 });
        const handle = persistStore(data, adaptor, { debounce: 10 });
        handle.dispose();
        const adds = add.mock.calls.filter(([type]) => type === "pagehide");
        const removes = remove.mock.calls.filter(([type]) => type === "pagehide");
        expect(adds).toHaveLength(1);
        expect(removes).toHaveLength(1);
        expect(removes[0]![1]).toBe(adds[0]![1]);
      } finally {
        add.mockRestore();
        remove.mockRestore();
      }
    });

    test("ignores a repeated dispose", () => {
      const remove = vi.spyOn(window, "removeEventListener");
      try {
        const adaptor = createAdaptor('{"count":0}');
        const data = store({ count: 0 });
        const handle = persistStore(data, adaptor, { debounce: 10 });
        handle.dispose();
        handle.dispose();
        data.count(1);
        flush();
        expect(remove.mock.calls.filter(([type]) => type === "pagehide")).toHaveLength(1);
        expect(adaptor.write).not.toHaveBeenCalled();
      } finally {
        remove.mockRestore();
      }
    });

    test("cancels a pending debounced write on dispose", async () => {
      const adaptor = createAdaptor('{"count":0}');
      const data = store({ count: 0 });
      const handle = persistStore(data, adaptor, { debounce: 10 });
      data.count(1);
      flush(); // the drain arms the debounced write — a timer is pending at dispose
      handle.dispose();
      await delay(30);
      expect(adaptor.write).not.toHaveBeenCalled();
    });
  });
});
