import { describe, expect, test, vi, afterEach } from "vite-plus/test";
import { effect, flush, setFlushErrorHandler, signal } from "@hellajs/core";
import { delay } from "@utils/test-helpers.js";
import { captureScheduledMicrotasks } from "./helpers";

afterEach(() => {
  setFlushErrorHandler(null);
  flush();
});

describe("core", () => {
  describe("setFlushErrorHandler", () => {
    // Shared by the rethrow and throwing-handler scenarios: a subscribed thrower
    // (first in the queue) and a survivor behind it, both cleared of their creation run.
    const abortingDrain = (error: unknown) => {
      const s = signal(0);
      const thrower = vi.fn(() => {
        if (s() > 0) throw error;
      });
      const survivor = vi.fn(() => {
        s();
      });
      effect(thrower);
      effect(survivor);
      thrower.mockClear();
      survivor.mockClear();
      return { s, thrower, survivor };
    };
    test("a scheduled-drain throw calls the handler once and a later write's flush recovers the survivors", async () => {
      const s = signal(0);
      const tick = signal(0);
      const error = new Error("drain aborted");
      const handler = vi.fn<(error: unknown) => void>(() => {});
      setFlushErrorHandler(handler);
      const thrower = vi.fn(() => {
        if (s() > 0) throw error;
      });
      const survivor = vi.fn(() => {
        s();
        tick();
      });
      effect(thrower);
      effect(survivor);
      thrower.mockClear();
      survivor.mockClear();

      const scheduled = captureScheduledMicrotasks(() => {
        s(1);
      });
      scheduled[0]!(); // thrower throws — dispatch, abort, survivors intact

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledWith(error);
      expect(thrower).toHaveBeenCalledTimes(1);
      expect(survivor).not.toHaveBeenCalled();

      tick(1); // schedules a fresh drain on the real microtask
      await delay();
      expect(survivor).toHaveBeenCalledTimes(1);
      expect(handler).toHaveBeenCalledTimes(1); // no second dispatch
    });

    test("manual flush over the same throwing effect throws to its caller and skips the handler", async () => {
      const s = signal(0);
      const handler = vi.fn<(error: unknown) => void>(() => {});
      setFlushErrorHandler(handler);
      const thrower = vi.fn(() => {
        if (s() > 0) throw new Error("manual flush throw");
      });
      effect(thrower);
      thrower.mockClear();

      s(1);
      expect(() => flush()).toThrow("manual flush throw");
      expect(handler).not.toHaveBeenCalled();

      await delay(); // the pending scheduled drain then finds an empty remainder
      expect(handler).not.toHaveBeenCalled();
    });

    test("unregistering the handler restores the rethrow path", () => {
      const { s, thrower, survivor } = abortingDrain(new Error("rethrow path"));
      const handler = vi.fn<(error: unknown) => void>(() => {});
      setFlushErrorHandler(handler);
      setFlushErrorHandler(null);

      const scheduled = captureScheduledMicrotasks(() => {
        s(1);
      });
      expect(() => scheduled[0]!()).toThrow("rethrow path");
      expect(handler).not.toHaveBeenCalled();
      expect(thrower).toHaveBeenCalledTimes(1);
      expect(survivor).not.toHaveBeenCalled();
    });

    test("a throwing handler does not corrupt the queue and the next flush recovers the survivors", () => {
      const { s, survivor } = abortingDrain(new Error("drain aborted"));
      setFlushErrorHandler(() => {
        throw new Error("handler threw");
      });

      const scheduled = captureScheduledMicrotasks(() => {
        s(1);
      });
      expect(() => scheduled[0]!()).toThrow("handler threw");

      flush(); // abort semantics held — survivors recover
      expect(survivor).toHaveBeenCalledTimes(1);
    });
  });
});
