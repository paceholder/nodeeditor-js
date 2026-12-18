/**
 * The one rule about port names: two ports of one node never share a name. Ports without
 * a name are not compared.
 */
import { type Rejection, rejectionOf } from "../../base/result.js";

interface Named {
  readonly id: string;
  readonly name?: string;
}

/** A rejection naming the first two ports of `node` that share a name, or undefined. */
export function duplicatePortName(
  node: string,
  ports: readonly Named[],
): Rejection | undefined {
  const seen = new Map<string, string>();
  for (const port of ports) {
    if (port.name === undefined) continue;
    const other = seen.get(port.name);
    if (other !== undefined) {
      return rejectionOf(
        "duplicate-id",
        `Ports ${other} and ${port.id} of node ${node} share the name "${port.name}"`,
        [node, other, port.id],
      );
    }
    seen.set(port.name, port.id);
  }
  return undefined;
}
