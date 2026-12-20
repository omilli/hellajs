/**
 * Interval polling controller for periodic resource refetch.
 */
import type { LifecycleController } from "./lifecycle";
import { untracked, hasDocument, isFunction } from "./core";

/** Configuration for creating a polling controller. */
interface PollingConfig<TTransformed> {
  /** Interval in ms, false to disable, or function returning interval based on current data. */
  refetchInterval:
    | number
    | false
    | undefined
    | ((data: TTransformed | undefined) => number | false);
  /** Whether to continue polling when the tab is hidden. */
  refetchIntervalInBackground: boolean;
  /** Reactive accessor for current (transformed) data, used to compute dynamic intervals. */
  data: () => TTransformed | undefined;
  /** Callback invoked on each poll tick. */
  run: (force: boolean) => void;
}

/**
 * @internal
 * Creates a polling controller with setup/clear methods wrapping recursive setTimeout polling that respects tab visibility and dynamic intervals.
 * @template TTransformed - The transformed data type used by dynamic interval functions
 * @param config - Polling configuration
 * @returns An object with setup and clear methods
 */
export function createPolling<TTransformed>(
  config: PollingConfig<TTransformed>,
): LifecycleController {
  const { refetchInterval, refetchIntervalInBackground, data, run } = config;

  /** Resolves the fixed or dynamic interval for the initial arm and every tick. */
  const getInterval = (): number | false | undefined =>
    isFunction(refetchInterval)
      ? (refetchInterval as (data: TTransformed | undefined) => number | false)(untracked(data))
      : (refetchInterval as number);

  let cleanup: (() => void) | undefined;

  /** Tears down the active polling timer and clears its cleanup function. */
  const clear = () => {
    cleanup?.();
    cleanup = undefined;
  };

  /** Sets up recursive setTimeout polling that respects tab visibility and dynamic intervals. */
  const setup = () => {
    clear();

    let stopped = false;

    const executePoll = () => {
      if (!refetchIntervalInBackground && hasDocument() && document.visibilityState === "hidden")
        return;
      run(false);
    };

    const scheduleNext = (interval: number) => {
      if (stopped) return;

      const timeoutId = setTimeout(() => {
        executePoll();
        const nextInterval = getInterval();
        if (nextInterval && nextInterval > 0) {
          scheduleNext(nextInterval);
        }
      }, interval);

      // The replaced cleanup belonged to an already-fired timeout (scheduleNext
      // re-enters only from inside it) and shares `stopped`, so nothing is lost.
      cleanup = () => {
        stopped = true;
        clearTimeout(timeoutId);
      };
    };

    const initialInterval = getInterval();

    if (initialInterval && initialInterval > 0) {
      scheduleNext(initialInterval);
    }
  };

  return { setup, clear };
}
