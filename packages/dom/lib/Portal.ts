import { resolveNode, childNamespaceOf } from "./internal/render";
import { queueMountWalk } from "./internal/queue";
import { cleanupSubtree } from "./internal/cleanup";
import { registry } from "./registry";
import { getState } from "./internal/state";
import { peekHydrateContext } from "./internal/hydrate";
import { constructFresh } from "./internal/adoption";
import type { PortalProps, HellaChild } from "./types/nodes";

const INSERT_METHODS: Record<string, keyof Element> = Object.freeze({
  prepend: "prepend",
  replace: "replaceChildren",
  before: "before",
  after: "after",
  append: "appendChild",
});

/**
 * Renders children to a different DOM location while maintaining lifecycle.
 * Uses boundary markers for cleanup tracking, similar to ForEach.
 * @param props Portal props with target selector, insert type, and children
 * @returns Function that mounts portal content
 * @throws {Error} When `type` is not a valid insertion method (at construction), or when the
 * target selector matches no element in the document (checked at first effect run, not at construction).
 */
export function Portal(props: PortalProps): JSX.Element {
  const { to, type = "append", children = [] } = props;

  if (!Object.hasOwn(INSERT_METHODS, type)) {
    throw new Error(
      '[dom] Portal: type must be one of "append" | "prepend" | "replace" | "before" | "after", received ' +
        JSON.stringify(type),
    );
  }
  const childNodes = Array.isArray(children) ? children : [children];

  const fn = ((parent: Element) => {
    const hctx = peekHydrateContext();
    const anchor = hctx ? hctx.anchor : document.createTextNode("");
    if (!hctx) parent.appendChild(anchor);

    let portalNodes: Node[] = [];

    registry.addEffect(anchor, () => {
      if (portalNodes.length > 0) return;

      const target = document.querySelector(to);
      if (!target) throw new Error(`[dom] Portal: target "${to}" not found in document`);
      const ns = childNamespaceOf(target);

      const fragment = document.createDocumentFragment();
      let i = 0;
      const len = childNodes.length;
      while (i < len) {
        const child = childNodes[i++] as HellaChild;
        // Portal content mounts into its target — never claims (the target's children belong to
        // whatever manages them; adoption ownership ends at the portal's in-place anchor).
        const node = constructFresh(() => resolveNode(child, anchor, ns));
        portalNodes.push(node);
        fragment.appendChild(node);
      }

      (target[INSERT_METHODS[type]!] as (content: DocumentFragment) => void)(fragment);
      // Deliver afterMount for the inserted content: the remote target is not a
      // registered observer container, so the insertion is invisible to the
      // scoped observer — the walk must be queued explicitly.
      i = 0;
      const portalLen = portalNodes.length;
      while (i < portalLen) {
        const inserted = portalNodes[i++]!;
        queueMountWalk(inserted);
      }
    });

    getState(anchor).portalCleanup = () => {
      let i = 0;
      const len = portalNodes.length;
      while (i < len) {
        const node = portalNodes[i++]!;
        // Unwind the removed subtree's state (hooks, wirings, nested portals)
        // before detaching it — the remote target is not an observed container,
        // so plain removeChild would strand nested portal content there.
        cleanupSubtree(node);
        node.parentNode?.removeChild(node);
      }
      portalNodes = [];
    };
  }) as JSX.Element;

  fn.isDynamic = true;
  fn.ssr = { kind: "portal", props };
  return fn;
}
