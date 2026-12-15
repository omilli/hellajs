import { deleteState, peekState } from "./state";
import type { ElementState } from "./state";
import type { DirectListenerSpec, HookType } from "../types/nodes";

/**
 * Direct-handler registration signature — the direct-events feature's `bindDirectHandler` implementation.
 */
type BindDirectHandlerFn = (
  element: Element,
  type: string,
  handler: EventListener | DirectListenerSpec,
) => void;

/**
 * Direct-handler removal signature — the direct-events feature's `removeDirectHandlers` implementation.
 */
type RemoveDirectHandlersFn = (node: Node, handlers: Map<string, DirectListenerSpec>) => void;

let cleanedRootMarker: ((root: Node) => void) | null = null;

/**
 * @internal
 * Wires the cleaned-root marker from queue.ts — the mark state lives with the observer
 * (queue.ts imports cleanupSubtree from here, so this module must not import queue.ts).
 * A null marker (queue.ts never loaded) leaves no marks and the observer skip never engages.
 */
export function setCleanedRootMarker(mark: (root: Node) => void): void {
  cleanedRootMarker = mark;
}

/**
 * @internal
 * Sets a direct (non-delegated) event handler on an element — wraps the handler with
 * error-boundary support and replaces the previous handler for the same event type.
 * The default (direct-events feature not loaded) registers nothing: `e:` JSX loads the
 * feature via the compiler, and hand-built `e` buckets need the documented
 * `import "@hellajs/dom/features/direct-events"` escape hatch.
 *
 * Exported `let` is deliberate: the feature swaps the implementation at module init
 * through {@link setDirectEventFeature} (the injection pattern) while
 * every importer keeps the live binding. Hosted in cleanup.ts, not events.ts:
 * `clean` reads `removeDirectHandlers` locally, and events.ts imports render.ts
 * (which imports cleanup.ts) — an events host made cleanup → events a module cycle.
 * @param element Target element
 * @param type Event type (e.g., 'focus', 'blur', 'load')
 * @param handler Event handler function, or a `{ handler, options }` spec whose
 * native listener options (once/passive/capture) are forwarded to addEventListener
 */
export let bindDirectHandler: BindDirectHandlerFn = () => {};

/**
 * @internal
 * Removes all direct handlers from an element during cleanup. The default
 * (direct-events feature not loaded) does nothing — direct-handler maps are only
 * allocated by the feature's registration.
 * @param node Node to cleanup
 * @param handlers The node's direct-handler map (caller already holds the state)
 */
export let removeDirectHandlers: RemoveDirectHandlersFn = () => {};

/**
 * The direct-events feature's handler implementations, registered at its module init.
 */
interface DirectEventFeature {
  bindDirectHandler: BindDirectHandlerFn;
  removeDirectHandlers: RemoveDirectHandlersFn;
}

/**
 * @internal
 * Registers the direct-events feature's handler machinery (the injection
 * pattern — the implementations live in `lib/features/direct-events.ts` so unused
 * `e:` wiring tree-shakes out of bundles that never load the feature).
 * @param feature The direct-event handler implementations
 */
export function setDirectEventFeature(feature: DirectEventFeature): void {
  bindDirectHandler = feature.bindDirectHandler;
  removeDirectHandlers = feature.removeDirectHandlers;
}

/**
 * @internal
 * Runs all hooks of the given type on a node.
 * Passes the element to hooks that expect it (excludes beforeMount, afterDestroy).
 * @param node The DOM node to run hooks on
 * @param type The hook type to run
 * @param state Pre-fetched state — pass when the caller already holds it to skip the WeakMap read
 */
export function runHooks(node: Node, type: HookType, state?: ElementState) {
  const hooks = (state ?? peekState(node))?.hooks?.[type];
  if (!hooks) return;
  const len = hooks.length;
  if (len === 0) return;

  const el = node as Element;
  let i = 0;
  while (i < len) {
    const hook = hooks[i]!;
    i++;
    if (type !== "beforeMount" && type !== "afterDestroy") {
      (hook as (node: Element) => void)(el);
    } else {
      (hook as () => void)();
    }
  }
}

/**
 * Runs a node's five component cleanup slots and drains its effects — the per-occupant teardown
 * `clean` (which adds the hooks, `componentScope`, and direct handlers) shares with
 * `drainAnchorCleanup` (which keeps the state entry).
 * @param state The node's element state
 */
function drainComponentSlots(state: ElementState): void {
  state.portalCleanup?.();
  state.forEachCleanup?.();
  state.lazyCleanup?.();
  state.transitionCleanup?.();
  state.suspenseCleanup?.();

  const effects = state.effects;
  if (effects) {
    let i = 0;
    const len = effects.length;
    while (i < len) {
      effects[i++]!();
    }
    effects.length = 0;
  }
}

/**
 * @internal
 * Disposes a single node: runs hooks, calls cleanup functions, removes handlers, then deletes
 * its state. A node without state returns at once — the subtree walk in `cleanupSubtree` reaches
 * every descendant, state-carrying or not.
 * @param node The DOM node to clean up
 */
function clean(node: Node) {
  const state = peekState(node);
  if (!state) return;

  runHooks(node, "beforeDestroy", state);

  state.componentScope?.();
  drainComponentSlots(state);

  if (state.directHandlers) removeDirectHandlers(node, state.directHandlers);

  runHooks(node, "afterDestroy", state);
  deleteState(node);
}

/**
 * @internal
 * Drains a persistent region anchor's component state at reactive-region re-run start: runs the
 * five component cleanup slots (`componentScope` excluded — the anchor never carries a component
 * scope) and drains `effects`, then clears them. Unlike `clean`, keeps the state entry — the
 * region anchor persists across re-renders, only its per-run occupants are disposed.
 * @param node The region anchor to drain
 */
export function drainAnchorCleanup(node: Node) {
  const state = peekState(node);
  if (!state) return;
  drainComponentSlots(state);
}

/**
 * @internal
 * Iteratively traverses all descendants of a node using a stack.
 * @param node The root node to traverse from
 * @param callback Function called for each descendant
 */
export function traverseDescendants(node: Node, callback: (node: Node) => void) {
  const stack: Node[] = [node];
  let current: Node | undefined;

  while ((current = stack.pop())) {
    callback(current);

    if (current.nodeType === Node.ELEMENT_NODE && current.hasChildNodes()) {
      const children = current.childNodes;
      let i = children.length;
      while (i--) stack.push(children[i]!);
    }
  }
}

/**
 * @internal
 * Cleans up a node and all its descendants: one root-first walk, `clean` per state-carrying
 * node (a node without state costs one `peekState`). Root-first visiting keeps a cleaned root's
 * hooks ahead of its descendants' hooks. After the walk the root is marked so the observer's
 * removal record for it skips the re-walk.
 * @param root The root node to clean up
 */
export function cleanupSubtree(root: Node) {
  traverseDescendants(root, clean);
  cleanedRootMarker?.(root);
}
