/** Find a port of a node by its name. */
import type { NodeId } from "../../base/ids/ids.js";
import type { GraphReader } from "./reader.js";
import type { PortRecord } from "./records.js";

/**
 * The port of `node` whose `name` is `name`, or undefined when the node does not exist or
 * has no port of that name. Names are unique within a node, so at most one port matches.
 */
export function findPort(
  reader: Pick<GraphReader, "portsOf">,
  node: NodeId,
  name: string,
): PortRecord | undefined {
  return reader.portsOf(node).find((p) => p.name === name);
}
