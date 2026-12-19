/**
 * The direction of a dataflow wire: from its output to its input, read from the two ports'
 * flows and never from the order of the connection's ends.
 */
import type { ConnectionDirectionPolicy } from "../core/index.js";
import { flowOf } from "./signature.js";

/**
 * A connection direction policy for `createGraphModel({ connectionDirection })`. A wire between
 * an output and an input runs from the output (tail) to the input (head), whichever end was
 * drawn first; any other wire has no direction.
 */
export const direction: ConnectionDirectionPolicy = ({ ports: [p, q] }) => {
  const [a, b] = [flowOf(p), flowOf(q)];
  if (a === "output" && b === "input")
    return { way: "one", tail: p.id, head: q.id };
  if (a === "input" && b === "output")
    return { way: "one", tail: q.id, head: p.id };
  return undefined;
};
