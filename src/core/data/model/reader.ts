/**
 * Read interface shared by views, policies, planners and adapters.
 *
 * Works headlessly in any JavaScript runtime. Returned records are deep-readonly and
 * frozen unless freezing was turned off. All lists come back in deterministic order:
 * insertion order unless stated otherwise. While a structure batch is open,
 * reads throw `MisuseError`, so outside readers never see half-applied changes.
 */
import type {
  ConnectionId,
  GroupId,
  NodeId,
  PortId,
} from "../../base/ids/ids.js";
import { MisuseError } from "../../base/result.js";
import type { GraphStructure } from "./graph-structure.js";
import type {
  ConnectionRecord,
  GroupRecord,
  NodeRecord,
  PortRecord,
} from "./records.js";
import { createStateCache, type GraphState } from "./state.js";

export interface GraphReader {
  /** Increases by one for every committed batch that changed anything. */
  revision(): number;
  getNode(id: NodeId): NodeRecord | undefined;
  getPort(id: PortId): PortRecord | undefined;
  getConnection(id: ConnectionId): ConnectionRecord | undefined;
  getGroup(id: GroupId): GroupRecord | undefined;
  /** All nodes in insertion order. */
  nodes(): readonly NodeRecord[];
  ports(): readonly PortRecord[];
  connections(): readonly ConnectionRecord[];
  /** All groups in insertion order. */
  groups(): readonly GroupRecord[];
  /** Member nodes of a group, in node insertion order. */
  groupMembers(group: GroupId): readonly NodeRecord[];
  /** Nodes in paint order: `(z, seq)` ascending, last painted is on top. */
  paintOrder(): readonly NodeRecord[];
  /** Ports of a node in the node's presentation order. */
  portsOf(node: NodeId): readonly PortRecord[];
  /** Connections attached to either end of a node, in insertion order. */
  connectionsOfNode(node: NodeId): readonly ConnectionRecord[];
  /** Connections attached to a port, in insertion order. */
  connectionsOfPort(port: PortId): readonly ConnectionRecord[];
  /**
   * Whether any connection is attached to a port. Costs one lookup and allocates nothing, so
   * code that asks for every port in every frame uses it instead of `connectionsOfPort`.
   */
  isPortConnected(port: PortId): boolean;
  /** Distinct nodes joined to `node` by a connection, in insertion order; self excluded. */
  neighbors(node: NodeId): readonly NodeRecord[];
  /** Insertion sequence of a node, port, connection or group; undefined if absent. */
  seqOf(id: NodeId | PortId | ConnectionId | GroupId): number | undefined;
  /** The ID of the entity of `kind` whose insertion sequence is `seq`, if any. */
  idWithSeq(
    kind: "node" | "port" | "connection" | "group",
    seq: number,
  ): string | undefined;
  /** Snapshot of the whole committed graph; reused while the revision is unchanged. */
  state(): GraphState;
}

export function createGraphReader(structure: GraphStructure): GraphReader {
  const stateOf = createStateCache(structure);
  const guard = <T>(read: () => T): T => {
    if (structure.inBatch())
      throw new MisuseError("Cannot read the graph while a batch is open");
    return read();
  };
  const connectionsOf = (
    ids: readonly ConnectionId[],
  ): readonly ConnectionRecord[] =>
    ids.flatMap((id) => {
      const c = structure.connections.get(id);
      return c ? [c] : [];
    });

  return {
    revision: () => structure.revision(),
    getNode: (id) => guard(() => structure.nodes.get(id)),
    getPort: (id) => guard(() => structure.ports.get(id)),
    getConnection: (id) => guard(() => structure.connections.get(id)),
    nodes: () => guard(() => structure.nodes.list()),
    ports: () => guard(() => structure.ports.list()),
    connections: () => guard(() => structure.connections.list()),
    getGroup: (id) => guard(() => structure.groups.get(id)),
    groups: () => guard(() => structure.groups.list()),
    groupMembers: (group) =>
      guard(() =>
        structure.membersOf(group).flatMap((id) => {
          const n = structure.nodes.get(id);
          return n ? [n] : [];
        }),
      ),
    paintOrder: () => guard(() => structure.paintOrder()),
    portsOf: (node) =>
      guard(() =>
        (structure.nodes.get(node)?.ports ?? []).flatMap((id) => {
          const p = structure.ports.get(id);
          return p ? [p] : [];
        }),
      ),
    connectionsOfNode: (node) =>
      guard(() => connectionsOf(structure.indexes.connectionsOfNode(node))),
    connectionsOfPort: (port) =>
      guard(() => connectionsOf(structure.indexes.connectionsOfPort(port))),
    isPortConnected: (port) =>
      guard(() => structure.indexes.isPortConnected(port)),
    neighbors: (node) =>
      guard(() =>
        structure.indexes
          .neighbors(
            node,
            (id, from) => {
              const c = structure.connections.get(id);
              if (!c) return undefined;
              return c.ends[0].node === from ? c.ends[1].node : c.ends[0].node;
            },
            (id) => structure.nodes.seqOf(id),
          )
          .flatMap((id) => {
            const n = structure.nodes.get(id);
            return n ? [n] : [];
          }),
      ),
    seqOf: (id) =>
      guard(
        () =>
          structure.nodes.seqOf(id) ??
          structure.ports.seqOf(id) ??
          structure.connections.seqOf(id) ??
          structure.groups.seqOf(id),
      ),
    idWithSeq: (kind, seq) =>
      guard(() =>
        (kind === "node"
          ? structure.nodes
          : kind === "port"
            ? structure.ports
            : kind === "connection"
              ? structure.connections
              : structure.groups
        ).idAt(seq),
      ),
    state: () => guard(stateOf),
  };
}
