/**
 * Deterministic snapshot export.
 *
 * Walks the read model in its explicit orders: nodes in paint order, ports in the node's
 * presentation order, connections and groups in collection order. Only committed state is read, so
 * pending edits, previews, caches, viewport and selection never appear. Payloads are
 * shared by reference and never re-sorted, so opaque payloads stay byte-identical.
 */
import type { IdCounters } from "../../base/ids/id-generator.js";
import type { GraphReader } from "../../data/model/reader.js";
import {
  connectionToSnapshot,
  groupToSnapshot,
  nodeToSnapshot,
} from "./records.js";
import {
  FORMAT_VERSION,
  type GraphSnapshot,
  SNAPSHOT_FORMAT,
} from "./snapshot-types.js";

/** What export needs from a model: `GraphModel` satisfies it. */
export interface SnapshotSource {
  readonly reader: GraphReader;
  /**
   * The committed state, when `reader` shows more than that: a synced model displays
   * edits the backend has not confirmed yet, and those must not be exported.
   */
  confirmedReader?(): GraphReader;
  idCounters(): IdCounters;
}

export interface ExportOptions {
  /** Leave out the ID counters, producing a fragment. Defaults to false. */
  readonly fragment?: boolean;
}

/** Counters with keys in code-unit order, so equal state gives equal JSON text. */
function sortedIdCounters(counters: IdCounters): IdCounters {
  const out: Record<string, number | string> = {};
  for (const key of Object.keys(counters).sort()) {
    const value = counters[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

export function exportSnapshot(
  source: SnapshotSource,
  options: ExportOptions = {},
): GraphSnapshot {
  const reader = source.confirmedReader?.() ?? source.reader;
  const groups = reader.groups().map(groupToSnapshot);
  return {
    format: SNAPSHOT_FORMAT,
    version: FORMAT_VERSION,
    ...(options.fragment
      ? {}
      : { idCounters: sortedIdCounters(source.idCounters()) }),
    nodes: reader
      .paintOrder()
      .map((node) => nodeToSnapshot(node, reader.portsOf(node.id))),
    connections: reader.connections().map(connectionToSnapshot),
    ...(groups.length > 0 ? { groups } : {}),
  };
}
