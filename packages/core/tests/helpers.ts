// Shared core test helpers.

/**
 * Runs `run` with `globalThis.queueMicrotask` patched to collect the callbacks
 * it schedules instead of running them, restoring the native function in a
 * `finally`. Lets a test assert the scheduled drain's throw without leaking an
 * unhandled microtask rejection into the runner.
 */
export function captureScheduledMicrotasks(run: () => void): Array<() => void> {
  const scheduled: Array<() => void> = [];
  const native = globalThis.queueMicrotask;
  globalThis.queueMicrotask = (callback: () => void) => {
    scheduled.push(callback);
  };
  try {
    run();
  } finally {
    globalThis.queueMicrotask = native;
  }
  return scheduled;
}
