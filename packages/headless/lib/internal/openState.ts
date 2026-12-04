import { createExitMachine } from "./exitMachine";
import { pressChannel } from "./press";
import type { ExitMachine } from "./exitMachine";

/**
 * The open state's creation options: the controlled-or-internal seam every
 * overlay factory exposes.
 * @internal
 */
export interface OpenStateOptions {
  /** Controlled open-state getter; passing it makes the state controlled, omitting it keeps state internal. */
  open?: () => boolean;
  /** Called on every open-state change through `setOpen`, owned toggle and dismissal alike. */
  onOpenChange?: (next: boolean) => void;
  /** Milliseconds before an exit no `animationend` resolved unmounts the held subtree. Default 250. */
  fallbackMs?: number;
}

/**
 * The controlled-or-internal open state the overlay factories share: the
 * `isOpen`/`setOpen`/`toggle` channel over `pressChannel`, plus the exit
 * machine's render gate.
 * @internal
 */
export interface OpenState extends ExitMachine {
  /** Resolves the live open state: the controlled getter, else the internal signal. */
  isOpen: () => boolean;
  /** Lands the next state when uncontrolled (a no-op write when controlled); `onOpenChange` reports either way. */
  setOpen: (next: boolean) => void;
  /** Flips the open state. */
  toggle: () => void;
}

/**
 * Builds the open state the overlay factories share: a controlled `open`
 * getter reads through, omitting it seeds the internal signal, and every
 * `setOpen` reports through `onOpenChange`. The shared visible/exit machine
 * rides the channel's read: `visible` alone gates the render so an
 * open→closed flip never unmounts before the exit starts (reading `isOpen`
 * in the template would flash the subtree away one evaluation early); the
 * content stays mounted under `data-state="closed"` until its `animationend`
 * (or the fallback budget) unmounts it. The machine's open-watcher effect
 * registers here and disposes with the enclosing component scope — call in
 * component scope.
 * @internal
 * @param options The controlled getter, the change reporter, and the exit fallback budget.
 * @returns The `isOpen`/`setOpen`/`toggle` channel plus the machine's `visible` gate, `state` accessor, and `finishExit`.
 */
export function createOpenState(options: OpenStateOptions = {}): OpenState {
  const channel = pressChannel(options.open);
  const setOpen = (next: boolean): void => {
    channel.write(next);
    options.onOpenChange?.(next);
  };
  const machine = createExitMachine(channel.read, options.fallbackMs);
  return {
    isOpen: channel.read,
    setOpen,
    toggle: () => setOpen(!channel.read()),
    ...machine,
  };
}
