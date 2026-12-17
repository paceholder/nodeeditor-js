/** Record builders shared by model tests. */
import { connectionId, groupId, nodeId, portId } from "../../base/ids/ids.js";
import type {
  ConnectionRecord,
  GroupRecord,
  NodeRecord,
  PortRecord,
} from "./records.js";

export function mkNode(id: string, over: Partial<NodeRecord> = {}): NodeRecord {
  return {
    id: nodeId(id),
    type: "t",
    position: { x: 0, y: 0 },
    size: { width: 10, height: 10 },
    rotation: 0,
    mirrored: false,
    z: 0,
    ports: [],
    payload: null,
    ...over,
  };
}

export function mkPort(
  id: string,
  node: string,
  over: Partial<PortRecord> = {},
): PortRecord {
  return {
    id: portId(id),
    node: nodeId(node),
    direction: "undirected",
    type: "k",
    limit: "unlimited",
    ...over,
  };
}

export function mkConn(
  id: string,
  firstNode: string,
  firstPort: string,
  secondNode: string,
  secondPort: string,
): ConnectionRecord {
  return {
    id: connectionId(id),
    kind: "default",
    ends: [
      { node: nodeId(firstNode), port: portId(firstPort) },
      { node: nodeId(secondNode), port: portId(secondPort) },
    ],
  };
}

export function mkGroup(
  id: string,
  over: Partial<GroupRecord> = {},
): GroupRecord {
  return {
    id: groupId(id),
    title: "Group",
    locked: false,
    pinned: false,
    ...over,
  };
}
