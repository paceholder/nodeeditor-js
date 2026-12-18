/**
 * Incremental scene updates from committed patches.
 *
 * The patch tells which entities were touched. Geometry-relevant node and port field
 * changes, and changes of content fields the node's geometry declared (`dependsOn`),
 * rebuild that node and its incident connections; z-order and other changes only
 * refresh the cached record. Connection ops rebuild just that connection. A group frame is
 * rebuilt when its record or membership changes or a member's geometry is rebuilt. Work is done in
 * first-touched order, so results do not depend on incidental iteration order.
 */

import type { ConnectionId, GroupId, NodeId } from "../../base/ids/ids.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { ChangeEvent } from "../../edit/events/types.js";

/** Mutations the scene exposes to the updater. */
export interface SceneOps {
  readonly reader: GraphReader;
  /** Rebuild a node entry from the reader; false (and no entry) when the node is gone. */
  setNode(id: NodeId): boolean;
  refreshNodeRecord(id: NodeId): void;
  removeNode(id: NodeId): void;
  setConnection(id: ConnectionId): boolean;
  removeConnection(id: ConnectionId): void;
  /** Rebuild a group frame from the reader; drops it when the group is gone. */
  setGroup(id: GroupId): void;
  nodesOfType(type: string): readonly NodeId[];
  /** Content fields the node's geometry declared it depends on. */
  contentDependencies(id: NodeId): readonly string[];
  /** Connections of `kind` that have an entry, in model order. */
  connectionsOfKind(kind: string): readonly ConnectionId[];
}

const NODE_GEOMETRY_FIELDS = [
  "position",
  "size",
  "rotation",
  "mirrored",
  "type",
  "ports",
];
/** Every port field a placement rule (`sideOf`, `typePlacement`) may read; not `limit`. */
const PORT_GEOMETRY_FIELDS = [
  "type",
  "name",
  "label",
  "signature",
  "placement",
];

const touches = (fields: object, names: readonly string[]): boolean =>
  names.some((n) => n in fields);

/**
 * Apply a change event, or (with `forceNodes`) rebuild the given nodes and their incident
 * connections, which is how geometry registration changes are handled.
 */
export function applyChange(
  ops: SceneOps,
  event: ChangeEvent | undefined,
  forceNodes: readonly NodeId[] = [],
): void {
  const geometry = new Set<NodeId>(forceNodes);
  const records = new Set<NodeId>();
  const links = new Set<ConnectionId>();
  // Groups whose record, membership or member geometry changed.
  const groups = new Set<GroupId>(event?.changed.groups ?? []);
  for (const op of event?.patch.ops ?? []) {
    switch (op.entity) {
      case "node":
        if (op.op !== "update") geometry.add(op.record.id);
        else if (
          touches(op.fields, NODE_GEOMETRY_FIELDS) ||
          touches(op.fields, ops.contentDependencies(op.id))
        )
          geometry.add(op.id);
        else records.add(op.id);
        break;
      case "port": {
        if (op.op !== "update") geometry.add(op.record.node);
        else if (touches(op.fields, PORT_GEOMETRY_FIELDS)) {
          const owner = ops.reader.getPort(op.id)?.node;
          if (owner) geometry.add(owner);
        }
        break;
      }
      case "connection":
        links.add(op.op === "update" ? op.id : op.record.id);
        break;
      case "group":
        groups.add(op.op === "update" ? op.id : op.record.id);
        break;
    }
  }
  for (const id of geometry) {
    const group = ops.reader.getNode(id)?.group;
    if (group !== undefined) groups.add(group);
    if (!ops.setNode(id)) {
      ops.removeNode(id);
      continue;
    }
    for (const c of ops.reader.connectionsOfNode(id)) links.add(c.id);
  }
  for (const id of records) if (!geometry.has(id)) ops.refreshNodeRecord(id);
  for (const id of links) if (!ops.setConnection(id)) ops.removeConnection(id);
  for (const id of groups) ops.setGroup(id);
}

/**
 * A route registration changed for `kind`: recompute only that kind's paths (the built-in route modes rule,
 * The rule that route-only edits keep topology). Nodes are untouched; nothing is written to the model.
 */
export function applyRouteChange(ops: SceneOps, kind: string): void {
  for (const id of ops.connectionsOfKind(kind))
    if (!ops.setConnection(id)) ops.removeConnection(id);
}
