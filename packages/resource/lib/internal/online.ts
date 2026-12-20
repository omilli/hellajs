/**
 * Browser online/offline status: the module-level flag, the subscriber set,
 * and the window listeners registered once at load.
 */
import { hasNavigator, hasWindow } from "./core";

let onlineStatus = hasNavigator() ? navigator.onLine : true;
const onlineCallbacks = new Set<(online: boolean) => void>();

if (hasWindow()) {
  /** Updates the status flag and notifies every subscriber. */
  const setOnline = (status: boolean) => {
    onlineStatus = status;
    const cbs = Array.from(onlineCallbacks);
    let i = 0;
    const len = cbs.length;
    while (i < len) cbs[i++]!(status);
  };

  window.addEventListener("online", () => setOnline(true));
  window.addEventListener("offline", () => setOnline(false));
}

/** @internal Whether the browser is currently online. */
export function isOnline(): boolean {
  return onlineStatus;
}

/** @internal Subscribes to online/offline changes; returns the unsubscribe. */
export function onOnlineChange(callback: (online: boolean) => void): () => void {
  onlineCallbacks.add(callback);
  return () => onlineCallbacks.delete(callback);
}

/** @internal Clears every subscriber (factory reset); the status flag is untouched. */
export function resetOnline(): void {
  onlineCallbacks.clear();
}
