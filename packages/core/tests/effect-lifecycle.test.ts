import { describe, test, expect, vi } from "vite-plus/test";
import { effect, flush, signal } from "@hellajs/core";

describe("core", () => {
  describe("effect lifecycle", () => {
    test("cleanup disposing its own effect skips the re-run", () => {
      const count = signal(0);
      let disposer: () => void = () => {};
      const runs = vi.fn(() => {
        count();
        return () => disposer();
      });
      disposer = effect(runs);
      expect(runs).toHaveBeenCalledTimes(1);

      // The cleanup disposes the effect before the re-run: the scheduler sees the
      // zeroed flags and stops — the disposed effect never re-executes
      count(1);
      flush();
      expect(runs).toHaveBeenCalledTimes(1);

      // The disposal also dropped the subscription
      count(2);
      flush();
      expect(runs).toHaveBeenCalledTimes(1);
    });

    test("disposing a nested effect detaches it from its parent", () => {
      const count = signal(0);
      const childRuns = vi.fn(() => {
        count();
      });
      let childStop: () => void = () => {};
      const parentRuns = vi.fn(() => {
        childStop = effect(childRuns);
      });
      effect(parentRuns);
      expect(childRuns).toHaveBeenCalledTimes(1);

      childStop();
      count(1);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(1);
      expect(parentRuns).toHaveBeenCalledTimes(1);
    });

    test("a separate effect tracks and disposes independently of its creating parent", () => {
      const count = signal(0);
      const childRuns = vi.fn<() => number>(count);
      let childStop: () => void = () => {};
      effect(() => {
        childStop = effect(childRuns, { separate: true });
      });
      expect(childRuns).toHaveBeenCalledTimes(1);

      // Tracks its own dependencies: re-runs on writes to them
      count(1);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(2);

      // The returned cleanup disposes it
      childStop();
      count(2);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(2);
    });

    test("a parent re-run neither disposes nor re-runs its separate child", () => {
      const parentDep = signal(0);
      const childDep = signal(0);
      const childRuns = vi.fn<() => number>(childDep);
      effect(() => {
        parentDep();
        effect(childRuns, { separate: true });
      });
      expect(childRuns).toHaveBeenCalledTimes(1); // first child's synchronous first run

      // The parent re-run registers a fresh separate child (+1 for its first run);
      // the first child itself was neither re-run (would be 3) nor disposed (would
      // stop at 1) by the parent's re-run
      parentDep(1);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(2);

      // Both children are alive and track their own dependency (+2)
      childDep(1);
      flush();
      expect(childRuns).toHaveBeenCalledTimes(4);
    });

    test("rethrows a cleanup error from the disposer", () => {
      const dispose = effect(() => () => {
        throw new Error("boom");
      });
      expect(() => dispose()).toThrow("boom");
    });

    test("fully disposes the effect when its cleanup throws", () => {
      const s = signal(1);
      const runs = vi.fn(() => {
        s();
        return () => {
          throw new Error("boom");
        };
      });
      const dispose = effect(runs);
      expect(() => dispose()).toThrow("boom");

      // The error reached the caller, but the effect is already unlinked: the
      // write reaches nothing and the drain runs clean
      s(2);
      expect(() => flush()).not.toThrow();
      expect(runs).toHaveBeenCalledTimes(1);
    });
  });
});
