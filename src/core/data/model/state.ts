/**
 * Read snapshots.
 *
 * A `GraphState` holds ordered arrays of record references. Records are never mutated in
 * place (an update replaces the record object), so a kept state keeps showing the data
 * it was built from after later commits. States are built lazily, at most once per
 * revision, and frozen unless the structure was created with `freezeRecords: false`.
 */

import type { GraphStructure } from "./graph-structure.js";
import type {
  ConnectionRecord,
  GroupRecord,
  NodeRecord,
  PortRecord,
} from "./records.js";

/** Deep-readonly snapshot of the committed graph at one revision. */
export interface GraphState {
  readonly revision: number;
  /** Insertion order. */
  readonly nodes: readonly NodeRecord[];
  readonly ports: readonly PortRecord[];
  readonly connections: readonly ConnectionRecord[];
  readonly groups: readonly GroupRecord[];
  /** Nodes ordered by `(z, seq)` ascending. */
  readonly paintOrder: readonly NodeRecord[];
}

export function createStateCache(structure: GraphStructure): () => GraphState {
  let cached: GraphState | undefined;
  return () => {
    const revision = structure.revision();
    if (cached?.revision === revision) return cached;
    const built: GraphState = {
      revision,
      nodes: structure.nodes.list(),
      ports: structure.ports.list(),
      connections: structure.connections.list(),
      groups: structure.groups.list(),
      paintOrder: structure.paintOrder(),
    };
    cached = structure.freezeRecords ? Object.freeze(built) : built;
    return cached;
  };
}
