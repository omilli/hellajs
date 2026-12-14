import type { ReactiveNode } from "./system";
import { unlink } from "./system";

/**
 * @internal Unlinks every dependency after `depsTail` — the links the last
 * execution did not re-access.
 * @param sub The subscriber whose stale dependency links should be purged.
 */
export function purgeDeps(sub: ReactiveNode): void {
  const depsTail = sub.depsTail;
  let link = depsTail !== undefined ? depsTail.nextDep : sub.deps;
  while (link !== undefined) {
    link = unlink(link, sub);
  }
}
