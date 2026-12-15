import { isTemplateBuild, resolveValue } from "./internal/utils";
import { isFunction } from "./internal/core";
import { registry } from "./registry";
import { resolveNode, childNamespaceOf } from "./internal/render";
import { cleanupSubtree } from "./internal/cleanup";
import { claims, constructFresh } from "./internal/adoption";
import { getState } from "./internal/state";
import type { HydrateCtx } from "./internal/hydrate";
import type { HellaChild, ForEachProps } from "./types/nodes";

/**
 * Hydration-context source for the adoption branches below — the hydrate entry
 * (`lib/hydrate.ts`) registers the hydrate walker's context peek here at module init
 * (the injection pattern: ForEach must not import `internal/hydrate.ts`,
 * which would pin the whole walker into bundles that never hydrate). The default
 * (hydrate not loaded) yields undefined — every list builds fresh.
 */
let peekRegionContext: () => HydrateCtx | undefined = () => undefined;

/**
 * @internal
 * Registers the hydrate walker's context peek for the adoption branches.
 * @param peek Returns the active hydration context, or undefined when not hydrating
 */
export function setForEachHydrateContextSource(peek: () => HydrateCtx | undefined): void {
  peekRegionContext = peek;
}

/**
 * Removes one tracked item from the list parent with full cleanup. Nodes no longer under
 * `parent` (e.g. portal-moved) are left in place.
 */
function removeTrackedItem(item: Node, parent: Element): void {
  if (item.parentNode !== parent) return;
  cleanupSubtree(item);
  parent.removeChild(item);
}

/**
 * Indices of the longest increasing subsequence of `mapped`, skipping `-1` entries (fresh
 * keys). Patience method: a binary search over the candidate tails plus a predecessor chain.
 */
function longestIncreasingSubsequence(mapped: number[]): number[] {
  const len = mapped.length;
  const tails: number[] = [];
  const prevIndices = new Array(len).fill(-1);
  let i = 0;

  while (i < len) {
    if (mapped[i] === -1) {
      i++;
      continue;
    }

    let left = 0,
      right = tails.length;

    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (mapped[tails[mid]!]! < mapped[i]!) {
        left = mid + 1;
      } else {
        right = mid;
      }
    }

    left > 0 && (prevIndices[i] = tails[left - 1]);

    if (left === tails.length) {
      tails.push(i);
    } else {
      tails[left] = i;
    }
    i++;
  }

  const lis: number[] = [];
  if (tails.length > 0) {
    let curr = tails[tails.length - 1]!;
    while (curr !== -1) {
      lis.unshift(curr);
      curr = prevIndices[curr]!;
    }
  }
  return lis;
}

/**
 * Renders and updates a list of items using keyed reconciliation.
 * Trims unchanged prefix/suffix runs, then diffs the middle with LIS to minimize DOM moves.
 * @template T
 * @param props Component props with each and use
 * @returns Function that mounts the list into a parent element
 * @throws {Error} When props.each is missing or props.use is not a function.
 */
export function ForEach<T>(props: ForEachProps<T>): JSX.Element {
  if (!props.each) throw new Error("[dom] ForEach: each is required");
  if (!isFunction(props.use)) throw new Error("[dom] ForEach: use must be a function");
  const { each, use } = props;
  const extractKey = isFunction(props.key) ? props.key : undefined;
  const fn = ((parent: Element) => {
    let keyToNode = new Map<unknown, Node>(),
      keyToItem = new Map<unknown, T>(),
      currentKeys: unknown[] = [];

    let newKeys: unknown[] = [];
    let newExplicit: number[] = [];
    let newKeyToNode = new Map<unknown, Node>();
    let newKeyToItem = new Map<unknown, T>();
    const nodesToRemove: Node[] = [];
    const keyToOldIndex = new Map<unknown, number>();
    const toMove = new Set<number>();

    const hctx = peekRegionContext();
    const anchor = hctx ? hctx.anchor : document.createTextNode("");
    if (!hctx) parent.appendChild(anchor);

    /** Clears every live and temp tracking collection — nothing may hold a node after a wipe. */
    const resetTracking = () => {
      keyToNode.clear();
      keyToItem.clear();
      currentKeys.length = 0;
      newKeys.length = 0;
      newExplicit.length = 0;
      newKeyToNode.clear();
      newKeyToItem.clear();
      nodesToRemove.length = 0;
    };

    /**
     * Removes every tracked item from the list parent. Fast path: when the region owns the
     * parent's entire child list (tracked nodes plus the anchor), one `replaceChildren(anchor)`
     * replaces N `removeChild` calls — the engine allocates one mutation record instead of N,
     * a full-list clear pays no per-node record or removal cost.
     */
    const removeAllTracked = (listParent: Element) => {
      const items = Array.from(keyToNode.values());
      const tracked = new Set<Node>(items);
      let child = listParent.firstChild as ChildNode | null;
      let ownsParent = true;
      while (child) {
        if (child !== anchor && !tracked.has(child)) {
          ownsParent = false;
          break;
        }
        child = child.nextSibling;
      }
      if (!ownsParent) {
        let i = 0;
        const len = items.length;
        while (i < len) {
          removeTrackedItem(items[i++]!, listParent);
        }
        return;
      }
      let i = 0;
      const len = items.length;
      while (i < len) {
        const item = items[i++]!;
        if (item.parentNode === listParent) cleanupSubtree(item);
      }
      listParent.replaceChildren(anchor);
    };

    /**
     * First render under hydrate: adopts the marker-gathered server nodes when their count
     * matches the list. A flagged-build item claims+wires its server node in place (the compiled
     * build's construction calls attach its handlers/effects); a non-build result pairs
     * positionally. Returns false when there is nothing to adopt or the counts diverge — the
     * caller fresh-builds the region instead.
     */
    const adoptServerItems = (
      actualParent: Element,
      itemNs: string | undefined,
      arr: T[],
    ): boolean => {
      if (!hctx || hctx.existingNodes.length !== arr.length) return false;
      let i = 0;
      const len = arr.length;
      while (i < len) {
        const item = arr[i]!;
        const element = use(item, i);
        let key: unknown;
        const extracted = extractKey !== undefined ? extractKey(item, i) : undefined;
        if (extracted !== undefined) {
          key = extracted;
        } else if (element && isTemplateBuild(element)) {
          const vnodeKey = element.props?.key;
          if (vnodeKey !== undefined) key = vnodeKey;
        }
        if (key === undefined) {
          const id = (item as { id?: unknown })?.id;
          key = id !== undefined ? id : i;
        }
        if (element && isTemplateBuild(element)) {
          // Claim+wire: the build's construction calls claim this item's server node
          // (head = the item's gathered node) and attach its handlers/effects. The
          // per-item bound is the next item's head, so the leftover-marker scan never
          // walks into sibling items; the last item owns the region's remaining span.
          let node!: Node;
          claims!.adoptClaimFrame(
            actualParent,
            hctx.existingNodes[i]!,
            () => {
              const resolved = resolveNode(element, undefined, itemNs);
              if (resolved.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
                throw new Error("[dom] ForEach: use must return a single element");
              }
              node = resolved;
            },
            i + 1 < len ? hctx.existingNodes[i + 1]! : (hctx.claimBound ?? null),
          );
          keyToNode.set(key, node);
        } else {
          keyToNode.set(key, hctx.existingNodes[i]!);
        }
        keyToItem.set(key, item);
        currentKeys.push(key);
        i++;
      }
      // Mount-semantics anchor placement: reconcile inserts land before the boundary
      // (first suffix node, else the anchor), so the anchor must trail the adopted
      // items — post-hydrate appends then land after them, not in front of them.
      actualParent.insertBefore(anchor, hctx.existingNodes[len - 1]!.nextSibling);
      return true;
    };

    /**
     * First render with fresh builds (plain mount, or hydrate after a count mismatch): under
     * hydrate, warns and clears the region's server nodes first; builds every item with mount
     * semantics and inserts the batch before the anchor.
     */
    const buildFreshItems = (actualParent: Element, itemNs: string | undefined, arr: T[]): void => {
      if (hctx) {
        // count mismatch (server/client divergence) — warn, clear the region's server nodes, fresh-build
        console.warn(
          `[dom] hydrate mismatch: ForEach region had ${hctx.existingNodes.length} nodes, expected ${arr.length}`,
        );
        let i = 0;
        const len = hctx.existingNodes.length;
        while (i < len) {
          const rem = hctx.existingNodes[i++]!;
          if (rem.parentNode === actualParent) {
            cleanupSubtree(rem);
            actualParent.removeChild(rem);
          }
        }
      }
      const fragment = document.createDocumentFragment();
      const len = arr.length;
      let i = 0;
      while (i < len) {
        const item = arr[i]!;
        const element = use(item, i);
        let key: unknown;
        const extracted = extractKey !== undefined ? extractKey(item, i) : undefined;
        if (extracted !== undefined) {
          key = extracted;
        } else if (element && isTemplateBuild(element)) {
          const vnodeKey = element.props?.key;
          if (vnodeKey !== undefined) key = vnodeKey;
        }
        if (key === undefined) {
          const id = (item as { id?: unknown })?.id;
          key = id !== undefined ? id : i;
        }
        // Fresh build (hydrate mismatch or plain mount) — mount semantics even under an
        // active adoption claim frame (the mismatch degrade clears the region and rebuilds;
        // its rows must never claim the parent's remaining children).
        const node = constructFresh(() => resolveNode(element, undefined, itemNs));
        if (node.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
          throw new Error("[dom] ForEach: use must return a single element");
        }
        fragment.appendChild(node);
        keyToNode.set(key, node);
        keyToItem.set(key, item);
        currentKeys.push(key);
        i++;
      }
      actualParent.insertBefore(fragment, anchor);
    };

    /**
     * Resolves every new item's key, node, and reuse class into the temp collections. Key
     * resolution stays inlined in the loop (no per-item helper call). An extractor key or a
     * template-build `key` prop is explicit; a retained explicit key reuses its live node
     * without re-invoking `use`.
     */
    const collectNewItems = (arr: T[], itemNs: string | undefined): void => {
      const len = arr.length;
      let i = 0;
      while (i < len) {
        const item = arr[i]!;
        let element: HellaChild | undefined;
        let key: unknown;
        let explicit = false;
        const extracted = extractKey !== undefined ? extractKey(item, i) : undefined;
        if (extracted !== undefined) {
          key = extracted;
          explicit = true;
          // Extractor present: retained keys reuse their live node without re-invoking use.
          if (!keyToNode.has(key)) element = use(item, i);
        } else {
          element = use(item, i);
          if (element && isTemplateBuild(element)) {
            const vnodeKey = element.props?.key;
            if (vnodeKey !== undefined) {
              key = vnodeKey;
              explicit = true;
            }
          }
          if (key === undefined) {
            const id = (item as { id?: unknown })?.id;
            if (id !== undefined) {
              key = id;
              explicit = true;
            } else {
              key = i;
            }
          }
        }

        let node = keyToNode.get(key);
        if (element !== undefined && (!node || (!explicit && keyToItem.get(key) !== item))) {
          const resolved = resolveNode(element, undefined, itemNs);
          if (resolved.nodeType === Node.DOCUMENT_FRAGMENT_NODE) {
            throw new Error("[dom] ForEach: use must return a single element");
          }
          node = resolved;
        }
        newKeys.push(key);
        newExplicit.push(explicit ? 1 : 0);
        newKeyToNode.set(key, node!);
        newKeyToItem.set(key, item);
        i++;
      }
    };

    /**
     * Diffs the middle (untrimmed) range `[prefix, midEnd)`: maps each retained key to its old
     * index; an all-fresh middle inserts as one fragment before `boundary`, otherwise the longest
     * increasing subsequence of old indices stays put and every other node moves before the
     * boundary, back to front.
     */
    const applyMiddle = (
      actualParent: Element,
      prefix: number,
      midEnd: number,
      boundary: Node,
    ): void => {
      keyToOldIndex.clear();
      toMove.clear();
      const suffix = newKeys.length - midEnd;
      const oldMidEnd = currentKeys.length - suffix;
      let i = prefix;
      while (i < oldMidEnd) {
        keyToOldIndex.set(currentKeys[i], i);
        i++;
      }

      const midLen = midEnd - prefix;
      const mapped = new Array(midLen);
      let hasRetained = false;
      i = 0;
      while (i < midLen) {
        toMove.add(i);
        const key = newKeys[prefix + i];
        const oldNode = keyToNode.get(key);
        const newNode = newKeyToNode.get(key);
        if (oldNode && oldNode === newNode) {
          mapped[i] = keyToOldIndex.get(key) ?? -1;
          hasRetained = true;
        } else {
          mapped[i] = -1;
        }
        i++;
      }

      if (!hasRetained) {
        // Every middle key is fresh — one batched fragment insert before the boundary.
        const fragment = document.createDocumentFragment();
        i = prefix;
        while (i < midEnd) {
          fragment.appendChild(newKeyToNode.get(newKeys[i++])!);
        }
        actualParent.insertBefore(fragment, boundary);
        return;
      }

      const lis = longestIncreasingSubsequence(mapped);
      const lisLen = lis.length;
      i = 0;
      while (i < lisLen) {
        toMove.delete(lis[i++]!);
      }

      let moveAnchor: Node | null = boundary;
      i = midEnd - 1;
      while (i >= prefix) {
        const node = newKeyToNode.get(newKeys[i]!)!;
        toMove.has(i - prefix) && actualParent.insertBefore(node, moveAnchor);
        moveAnchor = node;
        i--;
      }
    };

    /**
     * Keyed reconcile of a non-first render: collects the new key/node/item sets, removes the
     * stale live nodes, trims the unchanged prefix/suffix, diffs the middle, then swaps the new
     * collections in as live.
     */
    const reconcile = (actualParent: Element, itemNs: string | undefined, arr: T[]): void => {
      newKeys.length = 0;
      newExplicit.length = 0;
      newKeyToNode.clear();
      newKeyToItem.clear();
      nodesToRemove.length = 0;

      collectNewItems(arr, itemNs);

      const liveEntries = Array.from(keyToNode.entries());
      let i = 0;
      const len = liveEntries.length;
      while (i < len) {
        const [key, node] = liveEntries[i++]!;
        if (node.parentNode !== actualParent) continue;
        const newNode = newKeyToNode.get(key);
        (!newNode || newNode !== node) && nodesToRemove.push(node);
      }

      i = 0;
      const removeLen = nodesToRemove.length;
      while (i < removeLen) {
        removeTrackedItem(nodesToRemove[i++]!, actualParent);
      }
      nodesToRemove.length = 0;

      // Prefix/suffix trim: positions whose key, node identity, and reuse class are unchanged
      // skip the diff entirely. Index-fallback keys must also hold the item reference, or a
      // positionally-equal replacement would trim stale content.
      const newLen = newKeys.length;
      const oldLen = currentKeys.length;
      const maxTrim = newLen < oldLen ? newLen : oldLen;
      let prefix = 0;
      while (
        prefix < maxTrim &&
        newKeys[prefix] === currentKeys[prefix] &&
        newKeyToNode.get(newKeys[prefix]) === keyToNode.get(currentKeys[prefix]) &&
        (newExplicit[prefix] === 1 || keyToItem.get(currentKeys[prefix]) === arr[prefix])
      ) {
        prefix++;
      }
      let suffix = 0;
      const maxSuffix = maxTrim - prefix;
      while (
        suffix < maxSuffix &&
        newKeys[newLen - 1 - suffix] === currentKeys[oldLen - 1 - suffix] &&
        newKeyToNode.get(newKeys[newLen - 1 - suffix]) ===
          keyToNode.get(currentKeys[oldLen - 1 - suffix]) &&
        (newExplicit[newLen - 1 - suffix] === 1 ||
          keyToItem.get(currentKeys[oldLen - 1 - suffix]) === arr[newLen - 1 - suffix])
      ) {
        suffix++;
      }

      const midEnd = newLen - suffix;
      if (midEnd > prefix) {
        // Insertion boundary: first suffix node, else the region anchor. Moves and inserts
        // never touch trimmed positions.
        const boundary = suffix > 0 ? newKeyToNode.get(newKeys[midEnd])! : anchor;
        applyMiddle(actualParent, prefix, midEnd, boundary);
      }

      const tempNode = keyToNode;
      const tempItem = keyToItem;
      const tempKeys = currentKeys;
      const tempExplicit = newExplicit;
      keyToNode = newKeyToNode;
      keyToItem = newKeyToItem;
      currentKeys = newKeys;
      newExplicit = tempExplicit;
      newKeyToNode = tempNode;
      newKeyToItem = tempItem;
      newKeys = tempKeys;
    };

    registry.addEffect(anchor, () => {
      const actualParent = anchor.parentNode as Element;
      if (!actualParent) return;
      const itemNs = childNamespaceOf(actualParent);
      const arr: T[] = resolveValue(each) as T[];

      if (arr.length === 0) {
        removeAllTracked(actualParent);
        resetTracking();
        return;
      }
      if (currentKeys.length === 0) {
        if (!adoptServerItems(actualParent, itemNs, arr)) {
          buildFreshItems(actualParent, itemNs, arr);
        }
        return;
      }
      reconcile(actualParent, itemNs, arr);
    });

    // anchor-owned lifecycle: the component's own text anchor carries the effect + this disposer,
    // so a reactive getter switching away from the list removes its output (removeTrackedItem per
    // item against the live parent) and disposes the effect (clean/drainAnchorCleanup on the anchor)
    getState(anchor).forEachCleanup = () => {
      const liveParent = anchor.parentNode;
      if (liveParent) removeAllTracked(liveParent as Element);
      resetTracking();
    };
  }) as JSX.Element;

  fn.isDynamic = true;
  fn.ssr = { kind: "forEach", props };
  return fn;
}
