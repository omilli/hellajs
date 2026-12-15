import { adopting, claims, peekClaimParent } from "./adoption";
import { getState, peekInsertionNs } from "./state";
import { cloneUpgrading, MATHML_NS, SVG_NS } from "./render";

/**
 * Rebuilds a parsed template tree in the namespace the live tree requires: children inherit a
 * foreign parent's namespace, `foreignObject` is the HTML integration point, and inline
 * `svg`/`math` elements switch context natively. The root intent is the caller's `ns` — the
 * compiler emits it from static JSX ancestry (happy-dom lacks the foreignObject/MathML
 * integration points and its HTML-context parse misnamespaces foreign-interior content, so
 * parsed trees are re-created through `createElementNS`; no tag tables — the compiler's param
 * replaced them). Runs once per unique html string (builders cache their create fns); the
 * create path itself stays a plain `cloneNode(true)`.
 * @param node The parsed node to rebuild
 * @param ns The parse namespace inherited from the insertion ancestry, or undefined for HTML
 * @returns The rebuilt node
 */
function rebuildInNamespace(node: Node, ns: string | undefined): Node {
  if (node.nodeType !== Node.ELEMENT_NODE) return node.cloneNode(true);
  const element = node as Element;
  const tag = element.tagName;
  const lower = tag.toLowerCase();
  // Unknown-in-HTML elements preserve the authored case in tagName (clipPath); known HTML
  // tags arrive uppercased, where creation is case-insensitive anyway.
  let elementNs = ns;
  if (lower === "svg") elementNs = SVG_NS;
  else if (lower === "math") elementNs = MATHML_NS;
  // An HTML-context parse uppercases unknown tagNames ("CIRCLE"); foreign-namespace creation
  // is case-sensitive, so an all-uppercase tag rebuilds from its lowercase form while mixed-case
  // authors (clipPath) pass through as parsed.
  const foreignTag = tag === tag.toUpperCase() && tag !== lower ? lower : tag;
  const rebuilt = elementNs
    ? document.createElementNS(elementNs, foreignTag)
    : document.createElement(tag);
  const attrs = element.attributes;
  let i = 0;
  const len = attrs.length;
  while (i < len) {
    const attr = attrs[i++]!;
    rebuilt.setAttribute(attr.name, attr.value);
  }
  // foreignObject is the HTML integration point: its children reset to HTML (the svg/math
  // inheritance rule mirrors childNamespaceOf — a foreign parent passes its namespace down
  // unless it is a foreignObject, and html parents pass undefined).
  const childNs = elementNs !== undefined && lower !== "foreignobject" ? elementNs : undefined;
  const children = element.childNodes;
  i = 0;
  const childLen = children.length;
  while (i < childLen) {
    rebuilt.appendChild(rebuildInNamespace(children[i++]!, childNs));
  }
  return rebuilt;
}

/**
 * Rebuilds a fragment's children in `ns` (the fragment itself is a passive container —
 * {@link rebuildInNamespace} recurses from each child element).
 * @param source The fragment whose children rebuild
 * @param ns The parse namespace, or undefined for HTML
 * @returns A fresh fragment holding the rebuilt children
 */
function rebuildFragment(source: DocumentFragment, ns: string | undefined): DocumentFragment {
  const rebuilt = document.createDocumentFragment();
  const children = source.childNodes;
  let i = 0;
  const len = children.length;
  while (i < len) {
    rebuilt.appendChild(rebuildInNamespace(children[i++]!, ns));
  }
  return rebuilt;
}

/**
 * Parses `html` and repairs namespaces: the parsed content rebuilds through
 * {@link rebuildInNamespace} so foreign-interior subtrees carry the namespace the compiled
 * ancestry requires (a bare `<circle>` template parsed in HTML would create an
 * HTMLUnknownElement — insertion into a live `<svg>` never upgrades the namespace).
 * @param html The template html
 * @param ns The parse namespace (compiler-supplied), or undefined for HTML
 * @returns The parsed content, correctly namespaced
 */
function parseWithContext(html: string, ns: string | undefined): DocumentFragment {
  const tpl = document.createElement("template");
  tpl.innerHTML = html;
  return rebuildFragment(tpl.content, ns);
}

/**
 * Parses `html` once into a `<template>` element and returns its create function.
 * @param html The html to parse
 * @param singleRoot When true, the create fn clones the parsed root element (throwing when
 * the html has no element root); otherwise it clones the whole content fragment
 * @returns The create function over the parsed template
 * @internal Exported for the builder caches in `lib/runtime.ts` (the only importer).
 */
export function parseBuilder(
  html: string,
  singleRoot: boolean,
  ns: string | undefined,
): () => Element | DocumentFragment {
  const content = parseWithContext(html, ns);
  if (singleRoot && !content.firstElementChild) {
    throw new Error(`[dom] template: html must contain a root element, received ${html}`);
  }
  const proto = singleRoot ? content.firstElementChild! : content;
  // The custom-elements feature (loaded by the compiler for hyphenated JSX tag names)
  // registers the parse-time scan + create-time upgrade; the default resolves every template
  // to a no-upgrade create path — the scan itself is the feature module's internal detail.
  const upgrade = cloneUpgrading?.hasCustomElements(proto)
    ? cloneUpgrading.upgradeClone
    : undefined;
  return singleRoot
    ? () => {
        // Adoption: claim the matching server node instead of cloning (identity preserved — the
        // claimed node is already positioned, so callers never re-append it).
        if (adopting()) {
          const claimed = claims!.claimElement(peekClaimParent(), proto as Element);
          claims!.verifyFoldedChildren(claimed, proto as Element);
          getState(claimed);
          return claimed;
        }
        let root = proto.cloneNode(true) as Element;
        // Component-boundary content (ForEach items, Lazy loaders, Suspense children) parses
        // without compiler knowledge of its insertion ancestry — the resolver's frame carries
        // the foreign namespace here; re-create only on mismatch (compiler-ns parses match).
        const intent = peekInsertionNs();
        if (intent !== undefined && root.namespaceURI !== intent) {
          root = rebuildInNamespace(root, intent) as Element;
        }
        if (upgrade) {
          const fresh = upgrade(root);
          // The pass replaces a node only with its own upgraded counterpart (same tag),
          // so the single-root arm's replacement is an Element.
          if (fresh) root = fresh as Element;
        }
        // Root-state-first: the root carries state from creation, so an external removal queues
        // the root itself (`collectRemovedNode`'s `hasState` fast path) and `cleanupSubtree`
        // walks the subtree once.
        getState(root);
        return root;
      }
    : () => {
        // Adoption: claim the static roots eagerly (inter-root regions are consumed into the
        // claim record for the wiring calls to dequeue). The token routes wiring calls to the
        // enclosing claim parent and carries the fragment scope via its first claimed root —
        // a fragment build never member-addresses its children, so the token itself is the
        // only surface the compiled output touches.
        if (adopting()) {
          return claims!.claimFragmentRoots(peekClaimParent(), proto as DocumentFragment);
        }
        const clone = proto.cloneNode(true) as DocumentFragment;
        const intent = peekInsertionNs();
        if (
          intent !== undefined &&
          clone.firstElementChild &&
          clone.firstElementChild.namespaceURI !== intent
        ) {
          clone.replaceChildren(...rebuildFragment(clone, intent).childNodes);
        }
        if (upgrade) upgrade(clone);
        // The first child carries the fragment's scope once mounted (mount anchors trail
        // content, so a leading static child is swap-stable); seeding its state here gives
        // the scope wiring a live carrier — the fragment itself is ephemeral on append.
        if (clone.firstChild) getState(clone.firstChild);
        return clone;
      };
}
