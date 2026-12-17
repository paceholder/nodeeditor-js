/**
 * The ends a connection update moves.
 *
 * A connection update replaces its `ends` as a pair. Only the positions whose endpoint
 * differs moved; the other end stays attached where it was.
 */
import type { Endpoint } from "../model/records.js";
import type { FieldChange } from "./types.js";

type Ends = readonly [Endpoint, Endpoint];

export interface MovedEnds {
  /** The endpoints the moved ends left, first end before second. */
  readonly old: readonly Endpoint[];
  /** The endpoints the moved ends reached, in the same order. */
  readonly new: readonly Endpoint[];
}

export function movedEnds(change: FieldChange<Ends> | undefined): MovedEnds {
  const old: Endpoint[] = [];
  const next: Endpoint[] = [];
  for (const i of [0, 1] as const) {
    const a = change?.old?.[i];
    const b = change?.new?.[i];
    if (a?.node === b?.node && a?.port === b?.port) continue;
    if (a) old.push(a);
    if (b) next.push(b);
  }
  return { old, new: next };
}
