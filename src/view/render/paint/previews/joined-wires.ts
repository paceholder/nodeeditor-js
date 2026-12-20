/**
 * The wires of the pairs a node drag has joined but not committed: connection entries that are
 * not in the model yet, for the move preview to route and paint like the wires the moved nodes
 * already have. Their kind is the one the connection policy planned.
 */
import type { ConnectionEntry, ConnectionId } from "../../../../core/index.js";
import type { DecorationCache } from "../../decorations/decoration-cache.js";
import type { JoinedPair } from "./preview-types.js";

/** One entry per pair, without a path: `previewGroups` routes it to the dragged position. */
export function joinedWires(
  pairs: readonly JoinedPair[],
): readonly ConnectionEntry[] {
  return pairs.map(({ moving, target, evaluation }, i) => {
    // Provisional and never stored; it only tells the wires of one preview apart.
    const id = `joined ${i}` as ConnectionId;
    return {
      id,
      record: {
        id,
        kind: evaluation.connectionKind ?? "default",
        ends: [moving, target],
      },
      seq: 0,
      path: undefined,
      route: undefined,
      paintedBounds: undefined,
      segments: [],
      segmentBounds: [],
    };
  });
}

/**
 * The same painting dependencies, with `wires` decorated as the connections they would become:
 * the decoration and direction policies are asked about a proposal, never about an ID the
 * model does not have.
 */
export function withProposals<
  D extends { readonly decorations?: DecorationCache },
>(deps: D, wires: readonly ConnectionEntry[]): D {
  const cache = deps.decorations;
  if (!cache || wires.length === 0) return deps;
  const proposed = new Set<ConnectionId>(wires.map((w) => w.id));
  return {
    ...deps,
    decorations: {
      ...cache,
      connection: (record) =>
        proposed.has(record.id)
          ? cache.proposed(record)
          : cache.connection(record),
    },
  };
}
