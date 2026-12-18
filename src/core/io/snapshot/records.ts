/**
 * Mapping between snapshot entries and model records.
 *
 * Snapshot entries mirror the records, so this is a thin conversion: defaults are filled
 * in on the way to records and omitted again on the way back. Keys are always built in a
 * fixed order, which keeps exported JSON deterministic.
 */
import { connectionId, groupId, nodeId, portId } from "../../base/ids/ids.js";
import type {
  ConnectionRecord,
  GroupRecord,
  NodeRecord,
  Payload,
  PortRecord,
  RouteConstraint,
} from "../../data/model/records.js";
import { normalizeRoute } from "../../data/model/route-constraints.js";
import { cloneJson } from "./json-value.js";
import type {
  ConnectionSnapshot,
  GroupSnapshot,
  NodeSnapshot,
  PortSnapshot,
} from "./snapshot-types.js";

export function portToRecord(port: PortSnapshot, owner: string): PortRecord {
  return {
    id: portId(port.id),
    node: nodeId(owner),
    direction: port.direction,
    type: port.type,
    limit: port.limit ?? "unlimited",
    ...(port.label === undefined ? {} : { label: port.label }),
    ...(port.name === undefined ? {} : { name: port.name }),
    ...(port.signature === undefined
      ? {}
      : { signature: cloneJson(port.signature) }),
    ...(port.placement === undefined
      ? {}
      : { placement: cloneJson(port.placement) }),
  };
}

/** `payload` overrides the snapshot's payload (used after a codec decoded it). */
export function nodeToRecord(
  node: NodeSnapshot,
  payload: Payload = cloneJson(node.payload),
): NodeRecord {
  return {
    id: nodeId(node.id),
    type: node.type,
    position: { x: node.position.x, y: node.position.y },
    size: { width: node.size.width, height: node.size.height },
    rotation: node.rotation ?? 0,
    mirrored: node.mirrored ?? false,
    z: node.z ?? 0,
    ports: node.ports.map((p) => portId(p.id)),
    ...(node.title === undefined ? {} : { title: node.title }),
    ...(node.status === undefined ? {} : { status: node.status }),
    payload,
    ...(node.capabilities === undefined
      ? {}
      : { capabilities: { ...node.capabilities } }),
    ...(node.group === undefined ? {} : { group: groupId(node.group) }),
  };
}

export function groupToRecord(group: GroupSnapshot): GroupRecord {
  return {
    id: groupId(group.id),
    title: group.title,
    locked: group.locked ?? false,
    pinned: group.pinned ?? false,
    ...(group.style === undefined ? {} : { style: group.style }),
  };
}

export function groupToSnapshot(group: GroupRecord): GroupSnapshot {
  return {
    id: group.id,
    title: group.title,
    ...(group.locked ? { locked: true } : {}),
    ...(group.pinned ? { pinned: true } : {}),
    ...(group.style === undefined ? {} : { style: group.style }),
  };
}

/** A copied `route` entry, or nothing for an absent or empty list. */
function routeField(route: readonly RouteConstraint[] | undefined): {
  readonly route?: readonly RouteConstraint[];
} {
  const list = normalizeRoute(route);
  return list ? { route: list.map((c) => ({ ...c })) } : {};
}

export function connectionToRecord(c: ConnectionSnapshot): ConnectionRecord {
  return {
    id: connectionId(c.id),
    kind: c.kind ?? "default",
    ends: [
      { node: nodeId(c.ends[0].node), port: portId(c.ends[0].port) },
      { node: nodeId(c.ends[1].node), port: portId(c.ends[1].port) },
    ],
    ...routeField(c.route),
  };
}

export function portToSnapshot(port: PortRecord): PortSnapshot {
  return {
    id: port.id,
    direction: port.direction,
    type: port.type,
    ...(port.limit === "unlimited" ? {} : { limit: port.limit }),
    ...(port.label === undefined ? {} : { label: port.label }),
    ...(port.name === undefined ? {} : { name: port.name }),
    ...(port.signature === undefined
      ? {}
      : { signature: cloneJson(port.signature) }),
    ...(port.placement === undefined
      ? {}
      : {
          placement: {
            x: port.placement.x,
            y: port.placement.y,
            ...(port.placement.normal === undefined
              ? {}
              : {
                  normal: {
                    x: port.placement.normal.x,
                    y: port.placement.normal.y,
                  },
                }),
          },
        }),
  };
}

export function nodeToSnapshot(
  node: NodeRecord,
  ports: readonly PortRecord[],
): NodeSnapshot {
  return {
    id: node.id,
    type: node.type,
    position: { x: node.position.x, y: node.position.y },
    size: { width: node.size.width, height: node.size.height },
    ...(node.rotation === 0 ? {} : { rotation: node.rotation }),
    ...(node.mirrored ? { mirrored: true } : {}),
    ...(node.z === 0 ? {} : { z: node.z }),
    ...(node.title === undefined ? {} : { title: node.title }),
    ...(node.status === undefined ? {} : { status: node.status }),
    ...(node.capabilities === undefined
      ? {}
      : { capabilities: { ...node.capabilities } }),
    ...(node.group === undefined ? {} : { group: node.group }),
    ports: ports.map(portToSnapshot),
    payload: node.payload,
  };
}

export function connectionToSnapshot(c: ConnectionRecord): ConnectionSnapshot {
  return {
    id: c.id,
    ...(c.kind === "default" ? {} : { kind: c.kind }),
    ends: [
      { node: c.ends[0].node, port: c.ends[0].port },
      { node: c.ends[1].node, port: c.ends[1].port },
    ],
    ...routeField(c.route),
  };
}
