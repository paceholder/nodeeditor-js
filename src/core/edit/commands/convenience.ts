/**
 * Convenience methods.
 *
 * Each one builds the matching command and calls `execute`, so a method and the explicit
 * command give identical results by construction.
 */
import type { ConnectionId, GroupId, NodeId } from "../../base/ids/ids.js";
import type { MirrorAxis, ResizeFixed } from "../../data/model/node-frame.js";
import type { NodeStatus } from "../../data/model/node-status.js";
import type { Endpoint, Payload } from "../../data/model/records.js";
import type { Size, Vec2 } from "../../data/model/values.js";
import type { CommandApi } from "./api.js";
import type { Command, ExecuteResult, PortEdit } from "./types.js";

type Of<K extends Command["kind"]> = Extract<Command, { kind: K }>;

export interface ConvenienceMethods {
  createNode(
    type: string,
    position: Vec2,
    extra?: { readonly payload?: Payload; readonly title?: string },
  ): ExecuteResult;
  deleteEntities(targets: {
    readonly nodes?: readonly NodeId[];
    readonly connections?: readonly ConnectionId[];
    readonly groups?: readonly GroupId[];
  }): ExecuteResult;
  /** Joins two ends, in the order drawn. */
  connect(
    first: Endpoint,
    second: Endpoint,
    connectionKind?: string,
  ): ExecuteResult;
  reconnect(
    connection: ConnectionId,
    end: "first" | "second",
    target: Endpoint,
  ): ExecuteResult;
  disconnect(connection: ConnectionId): ExecuteResult;
  moveNodes(moves: Of<"moveNodes">["moves"]): ExecuteResult;
  rotateNodes(nodes: readonly NodeId[], turns: 1 | -1): ExecuteResult;
  /** `fixed` defaults to the centre. */
  resizeNode(node: NodeId, size: Size, fixed?: ResizeFixed): ExecuteResult;
  /** `axis` defaults to `horizontal` (screen left and right swap). */
  mirrorNodes(nodes: readonly NodeId[], axis?: MirrorAxis): ExecuteResult;
  reorderNodes(nodes: readonly NodeId[], to: "front" | "back"): ExecuteResult;
  setPorts(
    node: NodeId,
    ports: readonly PortEdit[],
    affected: "remove" | "reject",
  ): ExecuteResult;
  updateNode(
    node: NodeId,
    changes: {
      readonly title?: string;
      /** A new status; `null` clears it. */
      readonly status?: NodeStatus | null;
      readonly payload?: Payload;
    },
  ): ExecuteResult;
  /** Put the nodes into one new group; its ID is in `changed.groups`. */
  groupNodes(
    nodes: readonly NodeId[],
    extra?: { readonly title?: string; readonly style?: string },
  ): ExecuteResult;
  ungroup(groups: readonly GroupId[]): ExecuteResult;
  addToGroup(group: GroupId, nodes: readonly NodeId[]): ExecuteResult;
  removeFromGroup(nodes: readonly NodeId[]): ExecuteResult;
  renameGroup(group: GroupId, title: string): ExecuteResult;
  setGroupLocked(group: GroupId, locked: boolean): ExecuteResult;
  setGroupPinned(group: GroupId, pinned: boolean): ExecuteResult;
}

export function createConvenience(api: CommandApi): ConvenienceMethods {
  return {
    createNode: (type, position, extra = {}) =>
      api.execute({ kind: "createNode", type, position, ...extra }),
    deleteEntities: (targets) =>
      api.execute({ kind: "deleteEntities", ...targets }),
    connect: (first, second, connectionKind) =>
      api.execute({
        kind: "connect",
        ends: [first, second],
        ...(connectionKind === undefined ? {} : { connectionKind }),
      }),
    reconnect: (connection, end, target) =>
      api.execute({ kind: "reconnect", connection, end, target }),
    disconnect: (connection) => api.execute({ kind: "disconnect", connection }),
    moveNodes: (moves) => api.execute({ kind: "moveNodes", moves }),
    rotateNodes: (nodes, turns) =>
      api.execute({ kind: "rotateNodes", nodes, turns }),
    resizeNode: (node, size, fixed) =>
      api.execute({
        kind: "resizeNode",
        node,
        size,
        ...(fixed === undefined ? {} : { fixed }),
      }),
    mirrorNodes: (nodes, axis) =>
      api.execute({
        kind: "mirrorNodes",
        nodes,
        ...(axis === undefined ? {} : { axis }),
      }),
    reorderNodes: (nodes, to) =>
      api.execute({ kind: "reorderNodes", nodes, to }),
    setPorts: (node, ports, affected) =>
      api.execute({ kind: "setPorts", node, ports, affected }),
    updateNode: (node, changes) =>
      api.execute({ kind: "updateNode", node, ...changes }),
    groupNodes: (nodes, extra = {}) =>
      api.execute({ kind: "groupNodes", nodes, ...extra }),
    ungroup: (groups) => api.execute({ kind: "ungroup", groups }),
    addToGroup: (group, nodes) =>
      api.execute({ kind: "addToGroup", group, nodes }),
    removeFromGroup: (nodes) => api.execute({ kind: "removeFromGroup", nodes }),
    renameGroup: (group, title) =>
      api.execute({ kind: "renameGroup", group, title }),
    setGroupLocked: (group, locked) =>
      api.execute({ kind: "setGroupLocked", group, locked }),
    setGroupPinned: (group, pinned) =>
      api.execute({ kind: "setGroupPinned", group, pinned }),
  };
}
