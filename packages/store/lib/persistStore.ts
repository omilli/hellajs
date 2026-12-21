import { signal, effect, isObject, isFunction, hasWindow } from "./internal/core";
import type {
  Store,
  Snapshot,
  PartialDeep,
  StoreAdaptor,
  PersistOptions,
  PersistHandle,
} from "./types";

/**
 * Persists a store through a storage adaptor: rehydrates persisted state at
 * creation and writes every change through once hydration settles.
 *
 * Hydration contract: a plain-value read applies before `persistStore` returns
 * (no flash of initial state); a promise read applies when it resolves, unless
 * a projected key changed first — then the in-memory state wins (dirty-skip).
 * Corrupt persisted state clears storage, keeps the initial state, and
 * reports through `onError` — the store never bricks on a bad stored value
 * (shape-drifted state materializes through `update()` instead). On the server (no `window`) the handle is inert: no adaptor
 * calls, no effects, `hydrated()` is true immediately.
 *
 * @template T
 * @param store Store to persist; hydration applies through $update(), so middleware, `equals`, and the settable-key registry all run on hydrated values
 * @param adaptor Storage backend; shipped: `localStorageAdaptor`, `sessionStorageAdaptor`
 * @param options Serializer, projection, debounce, and error-channel configuration
 * @returns Handle exposing the reactive `hydrated()` flag, the `ready` promise, and `dispose()`
 */
export function persistStore<T extends Record<string, unknown>>(
  store: Store<T, PropertyKey>,
  adaptor: StoreAdaptor,
  options?: PersistOptions<T>,
): PersistHandle {
  if (!hasWindow()) {
    return {
      hydrated: () => true,
      ready: Promise.resolve(),
      dispose: () => {},
    };
  }

  const {
    serialize = (state: PartialDeep<T>) => JSON.stringify(state),
    deserialize = (raw: string) => JSON.parse(raw) as PartialDeep<T>,
    partialize = (state: Snapshot<T>) => state as PartialDeep<T>,
    onError,
    debounce: debounceMs,
  }: PersistOptions<T> = options ?? {};

  const hydratedSignal = signal(false);
  let resolveReady!: () => void;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });

  let started = false;
  let dirty = false;
  let hydrated = false;
  let initialSerialization = "";
  let lastWritten: string | undefined;
  let pendingWrite: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  // Runs one adaptor call, reporting a synchronous throw and an async rejection
  // alike through onError; storage is left as the caller found it.
  const callAdaptor = (run: () => void | Promise<void>) => {
    try {
      Promise.resolve(run()).catch((error: unknown) => {
        onError?.(error);
      });
    } catch (error) {
      onError?.(error);
    }
  };

  const writeNow = (value: string) => callAdaptor(() => adaptor.write(value));

  const flushPending = () => {
    if (pendingWrite === undefined) return;
    if (timer !== undefined) {
      clearTimeout(timer);
      timer = undefined;
    }
    const value = pendingWrite;
    pendingWrite = undefined;
    writeNow(value);
  };

  const scheduleWrite = (value: string) => {
    if (debounceMs === undefined) {
      writeNow(value);
      return;
    }
    pendingWrite = value;
    if (timer !== undefined) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      flushPending();
    }, debounceMs);
  };

  // One effect is dirty-detector AND write-through: the immediate run captures
  // the baseline serialization; pre-hydration runs mark dirty and never write;
  // post-hydration runs dedupe against the last written string. The `hydrated`
  // flag is a plain read (not a reactive one) so the hydration flip itself
  // never triggers a write.
  const disposeEffect = effect(() => {
    const s = serialize(partialize(store.$snapshot()));
    if (!started) {
      started = true;
      initialSerialization = s;
      return;
    }
    if (!hydrated) {
      if (s !== initialSerialization) dirty = true;
      return;
    }
    if (s === lastWritten) return;
    lastWritten = s;
    scheduleWrite(s);
  });

  const onPageHide = () => {
    flushPending();
  };
  if (debounceMs !== undefined) window.addEventListener("pagehide", onPageHide);

  const finish = () => {
    hydrated = true;
    hydratedSignal(true);
    resolveReady();
  };

  const settle = (raw: string | null) => {
    if (raw === null) {
      // First run with empty storage: materialize the initial state.
      lastWritten = initialSerialization;
      writeNow(initialSerialization);
      finish();
      return;
    }
    if (dirty) {
      // A projected key changed before the read resolved — in-memory wins;
      // lastWritten stays unset so the next change persists the newer state.
      finish();
      return;
    }
    // Effects drain at the microtask boundary, after `finish()` has flipped
    // `hydrated` — the persist effect's write-back dedupes against
    // `lastWritten`, so hydration never echoes to storage.
    try {
      store.$update(deserialize(raw));
    } catch (error) {
      // Corrupt or rejected by the store: self-heal storage, keep the initial state.
      callAdaptor(() => adaptor.clear());
      onError?.(error);
      finish();
      return;
    }
    try {
      lastWritten = serialize(partialize(store.$snapshot()));
    } catch (error) {
      // The stored state hydrated fine — a serializer failure is reported, never a clear.
      onError?.(error);
    }
    finish();
  };

  try {
    const raw = adaptor.read();
    if (isObject(raw) && isFunction(raw.then)) {
      raw.then(
        (value) => {
          if (!disposed) settle(value ?? null);
        },
        (error: unknown) => {
          onError?.(error);
          if (!disposed) finish();
        },
      );
    } else {
      settle(raw as string | null);
    }
  } catch (error) {
    // A synchronously failing read mirrors a rejected promise read: report,
    // settle hydration, keep the initial state.
    onError?.(error);
    finish();
  }

  return {
    hydrated: hydratedSignal,
    ready,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      disposeEffect();
      if (timer !== undefined) clearTimeout(timer);
      pendingWrite = undefined;
      if (debounceMs !== undefined) window.removeEventListener("pagehide", onPageHide);
    },
  };
}
