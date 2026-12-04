import { effect } from "@hellajs/core";

/**
 * Returns focus to the target on the open state's first open→closed flip:
 * the effect arms while open and moves focus once on the flip to closed, so
 * the initial closed state never steals focus at mount. A target that
 * resolves undefined or detached is left alone. `onClosed` runs on the same
 * flip, before the focus move. Registers the effect in the calling (component)
 * scope — call in component scope so it disposes with it.
 * @internal
 * @param isOpen The open-state getter the effect tracks.
 * @param target Resolves the element focused on close.
 * @param onClosed Runs before the focus move on the closing flip.
 */
export function refocusOnClose(
  isOpen: () => boolean,
  target: () => HTMLElement | undefined,
  onClosed?: () => void,
): void {
  let wasOpen = false;
  effect(() => {
    if (isOpen()) wasOpen = true;
    else if (wasOpen) {
      wasOpen = false;
      onClosed?.();
      const el = target();
      if (el?.isConnected) el.focus();
    }
  });
}
