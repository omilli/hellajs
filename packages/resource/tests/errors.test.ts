import { describe, test, expect, beforeEach, afterEach } from "vite-plus/test";
import { flush } from "@hellajs/core";
import { deferred, delay, resetTestState } from "@utils/test-helpers.js";
import { resource } from "@hellajs/resource";

describe("resource", () => {
  describe("errors", () => {
    let originalFetch: typeof globalThis.fetch;

    beforeEach(() => {
      resetTestState();
      originalFetch = globalThis.fetch;
    });

    afterEach(() => {
      globalThis.fetch = originalFetch;
    });

    test("categorizes string rejection as unknown error", async () => {
      const r = resource(() => Promise.reject("API Error"));
      r.fetch({ force: true });
      expect(r.isLoading()).toBe(true);
      await delay(20);
      expect(r.status()).toBe("error");
      expect(r.error()?.message).toBe("API Error");
      expect(r.error()?.category).toBe("unknown");
      expect(r.isLoading()).toBe(false);
    });

    test("carries no status code from a string rejection", async () => {
      const r = resource(() => Promise.reject("HTTP 404: Not Found"));
      r.fetch({ force: true });
      await delay(20);
      expect(r.error()?.message).toBe("HTTP 404: Not Found");
      expect(r.error()?.category).toBe("unknown");
      expect(r.error()?.statusCode).toBeUndefined();
    });

    test("categorizes the HTTP error of a URL fetch by status", async () => {
      globalThis.fetch = (async () => ({
        ok: false,
        status: 404,
        statusText: "Not Found",
      })) as unknown as typeof globalThis.fetch;

      const r = resource("https://api.example.com/notfound");
      r.fetch({ force: true });
      await delay(20);
      expect(r.status()).toBe("error");
      expect(r.error()?.message).toBe("HTTP 404: Not Found");
      expect(r.error()?.category).toBe("not_found");
      expect(r.error()?.statusCode).toBe(404);
    });

    test("keeps initialData and idle status on an AbortError rejection", async () => {
      const r = resource(
        () => Promise.reject(new DOMException("Request was aborted", "AbortError")),
        {
          initialData: "initial",
        },
      );
      r.fetch({ force: true });
      await delay(20);
      expect(r.status()).toBe("idle");
      expect(r.data()).toBe("initial");
      expect(r.isLoading()).toBe(false);
    });

    test.each([
      ["HTTP 400: Bad Request", "client", 400],
      ["HTTP 500: Internal Server Error", "server", 500],
      ["HTTP 300: Multiple Choices", "unknown", 300],
    ])("categorizes %s rejections as %s", async (message, category, statusCode) => {
      const r = resource(() => Promise.reject(new Error(message)));
      r.fetch({ force: true });
      await delay(20);
      expect(r.status()).toBe("error");
      expect(r.error()?.message).toBe(message);
      expect(r.error()?.category).toBe(category);
      expect(r.error()?.statusCode).toBe(statusCode);
      expect(r.error()?.originalError).toBeInstanceOf(Error);
    });

    test("keeps initialData when the external signal is already aborted", async () => {
      const controller = new AbortController();
      controller.abort();

      const r = resource(() => delay("response", 10), {
        abortSignal: controller.signal,
        initialData: "initial",
      });

      r.fetch({ force: true });
      await delay(20);

      expect(r.data()).toBe("initial");
      expect(r.isLoading()).toBe(false);
      expect(r.status()).toBe("idle");
    });

    test("keeps initialData when the timeout aborts the fetch", async () => {
      const r = resource(() => delay("response", 50), {
        timeout: 10,
        initialData: "initial",
      });

      r.fetch({ force: true });
      await delay(20);

      expect(r.data()).toBe("initial");
      expect(r.isLoading()).toBe(false);
      expect(r.status()).toBe("idle");
    });

    test("aborts request", async () => {
      const r = resource(() => delay({ theme: "dark" }), { initialData: { theme: "light" } });
      r.fetch({ force: true });
      await delay(1);
      r.abort();
      flush();
      expect(r.data()?.theme).toBe("light");
      expect(r.status()).toBe("idle");
    });

    test("ignores late responses after abort", () => {
      const { promise, resolve } = deferred<unknown>();
      const r = resource(() => promise, { initialData: "initial" });
      r.fetch({ force: true });
      r.abort();
      resolve("resolved");
      flush();
      expect(r.data()).toBe("initial");
      expect(r.status()).toBe("idle");
    });

    test("allows requests after abort", async () => {
      const r = resource(() => delay("new data"), { initialData: "initial" });
      r.fetch({ force: true });
      r.abort();
      flush();
      expect(r.data()).toBe("initial");
      r.fetch({ force: true });
      await delay(20);
      expect(r.data()).toBe("new data");
      expect(r.status()).toBe("success");
    });

    test("ignores a fetch aborted in the same tick", async () => {
      const r = resource(() => delay("data", 10), { initialData: "initial" });

      r.fetch({ force: true });
      r.abort();

      await delay(20);

      expect(r.data()).toBe("initial");
      expect(r.status()).toBe("idle");
      expect(r.isLoading()).toBe(false);
    });
  });
});
