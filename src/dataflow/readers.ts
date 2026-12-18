/**
 * Readers that find inputs and outputs in a graph. They read the ports' signatures and
 * never the order of a connection's ends.
 */
import type {
  ConnectionRecord,
  Endpoint,
  GraphReader,
  NodeId,
  PortRecord,
} from "../core/index.js";
import { flowOf } from "./signature.js";

function endWith(
  reader: GraphReader,
  connection: Pick<ConnectionRecord, "ends">,
  flow: "input" | "output",
): Endpoint | undefined {
  const matching = connection.ends.filter((end) => {
    const port = reader.getPort(end.port);
    return port !== undefined && flowOf(port) === flow;
  });
  return matching.length === 1 ? matching[0] : undefined;
}

/** The end of a connection on an output, when exactly one end is. */
export const outputOf = (
  reader: GraphReader,
  connection: Pick<ConnectionRecord, "ends">,
): Endpoint | undefined => endWith(reader, connection, "output");

/** The end of a connection on an input, when exactly one end is. */
export const inputOf = (
  reader: GraphReader,
  connection: Pick<ConnectionRecord, "ends">,
): Endpoint | undefined => endWith(reader, connection, "input");

/** The input ports of a node, in the node's port order. */
export const inputsOf = (
  reader: GraphReader,
  node: NodeId,
): readonly PortRecord[] =>
  reader.portsOf(node).filter((p) => flowOf(p) === "input");

/** The output ports of a node, in the node's port order. */
export const outputsOf = (
  reader: GraphReader,
  node: NodeId,
): readonly PortRecord[] =>
  reader.portsOf(node).filter((p) => flowOf(p) === "output");
