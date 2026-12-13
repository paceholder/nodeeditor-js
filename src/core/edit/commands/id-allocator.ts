/**
 * ID allocation for planners.
 *
 * Wraps the pure generator and starting ID counters. Allocating changes nothing in the
 * model: the advanced counters travel on the patch and only count once they are committed.
 */
import type { IdCounters, IdGenerator } from "../../base/ids/id-generator.js";
import {
  type ConnectionId,
  connectionId,
  type GroupId,
  groupId,
  type NodeId,
  nodeId,
  type PortId,
  portId,
} from "../../base/ids/ids.js";

export interface IdAllocator {
  node(): NodeId;
  port(): PortId;
  connection(): ConnectionId;
  group(): GroupId;
  /** Counters after all allocations, or undefined if nothing was allocated. */
  counters(): IdCounters | undefined;
}

export function createIdAllocator(
  generator: IdGenerator,
  start: IdCounters,
): IdAllocator {
  let current = start;
  let used = false;
  const take = (kind: "node" | "port" | "connection" | "group"): string => {
    const next = generator.next(kind, current);
    current = next.counters;
    used = true;
    return next.id;
  };
  return {
    node: () => nodeId(take("node")),
    port: () => portId(take("port")),
    connection: () => connectionId(take("connection")),
    group: () => groupId(take("group")),
    counters: () => (used ? current : undefined),
  };
}
