/**
 * Watches a node's content for growth through `ResizeObserver`, the default
 * content watcher behind the scroll-area and message-scroller `observe`
 * seams. Hosts without the constructor (HappyDOM, old browsers) get an inert
 * dispose instead.
 * @internal
 * @param target The observed content node.
 * @param onGrow Called on every observed resize.
 * @returns The dispose disconnecting the observer.
 */
export function observeResize(target: Element, onGrow: () => void): () => void {
  const observerCtor = (globalThis as { ResizeObserver?: typeof ResizeObserver }).ResizeObserver;
  if (!observerCtor) return () => undefined;
  const observer = new observerCtor(onGrow);
  observer.observe(target);
  return () => observer.disconnect();
}
