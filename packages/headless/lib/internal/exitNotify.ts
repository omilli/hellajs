import { registry } from "@hellajs/dom";

/**
 * Arms the exit-notify listener pair `modal` and the anchored layer share.
 * The listeners tie to the node, NOT to the state: installed once, never
 * removed on the close-flip disarm (that would kill `onExited` before the
 * exit animation ends), removed only at node disposal through a
 * `beforeDestroy` hook. `animationend` is unfiltered (bubbled child
 * animations count, matching the dialog templates); `transitionend` is
 * filtered to the node's own transform (the drawer's exit channel — child
 * property transitions must stay inert). Both fire `onExited` only while
 * `state()` reads `"closed"`.
 * @internal
 * @param node The node whose exit ends.
 * @param state The open-state getter gating the notify.
 * @param onExited Called when the exit animation or transition ends while closed.
 */
export function armExitNotify(
  node: HTMLElement,
  state: () => "open" | "closed",
  onExited: () => void,
): void {
  const onExitEnd = (event: Event): void => {
    if (state() !== "closed") return;
    if (event.type === "transitionend") {
      if (event.target === node && (event as TransitionEvent).propertyName === "transform") {
        onExited();
      }
    } else {
      onExited();
    }
  };
  node.addEventListener("animationend", onExitEnd);
  node.addEventListener("transitionend", onExitEnd);
  registry.addHook(node, "beforeDestroy", () => {
    node.removeEventListener("animationend", onExitEnd);
    node.removeEventListener("transitionend", onExitEnd);
  });
}
