/**
 * The ends a connection update moves.
 *
 * A connection update replaces its `ends` as a pair. The two ends carry no order for the
 * library, so the pairs are compared as sets: an end moved when its endpoint is not in
 * the other pair. Swapping the ends moves no end; the other end stays attached where it
 * was.
 */
import type { Endpoint } from "../model/records.js";
import type { FieldChange } from "./types.js";

type Ends = readonly [Endpoint, Endpoint];

export interface MovedEnds {
  /** The endpoints the moved ends left, in the order of the old pair. */
  readonly old: readonly Endpoint[];
  /** The endpoints the moved ends reached, in the order of the new pair. */
  readonly new: readonly Endpoint[];
}

const same = (a: Endpoint, b: Endpoint): boolean =>
  a.node === b.node && a.port === b.port;

/** The endpoints of `from` that have no match in `to`, each match used once. */
function unmatched(
  from: readonly Endpoint[],
  to: readonly Endpoint[],
): Endpoint[] {
  const left = [...to];
  const out: Endpoint[] = [];
  for (const end of from) {
    const at = left.findIndex((other) => same(end, other));
    if (at < 0) out.push(end);
    else left.splice(at, 1);
  }
  return out;
}

export function movedEnds(change: FieldChange<Ends> | undefined): MovedEnds {
  const old = change?.old ?? [];
  const next = change?.new ?? [];
  return { old: unmatched(old, next), new: unmatched(next, old) };
}

/** Whether two pairs of ends join the same endpoints, in either order. */
export function sameEnds(a: Ends, b: Ends): boolean {
  return unmatched(a, b).length === 0 && unmatched(b, a).length === 0;
}
