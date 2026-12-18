/**
 * The dataflow rule for the default policy's `compatible` option. Two ports may meet when
 * their types are equal and one is an output and the other an input, or neither has a flow.
 * The verdict is the same for either order, because a wire may be drawn from either port
 * and revalidation reads the stored order. A refusal names both ports in words.
 */
import type { PortRecord } from "../core/index.js";
import { flowOf } from "./signature.js";

/** A port by its label, else its name, else its ID, in quotes. */
const nameOf = (port: PortRecord): string =>
  `"${port.label ?? port.name ?? port.id}"`;

const wordFor = (flow: "input" | "output" | undefined): string =>
  flow === undefined ? "has no flow" : `is an ${flow}`;

/** `true` when the two ports may meet, else the reason in words. */
export function compatible(a: PortRecord, b: PortRecord): true | string {
  if (a.type !== b.type)
    return `${nameOf(a)} carries "${a.type}" and ${nameOf(b)} carries "${b.type}"`;
  const fa = flowOf(a);
  const fb = flowOf(b);
  if (fa === undefined && fb === undefined) return true;
  if (fa !== undefined && fb !== undefined && fa !== fb) return true;
  const both = `${nameOf(a)} ${wordFor(fa)} and ${nameOf(b)} ${wordFor(fb)}`;
  if (fa === fb) return `${both}: an ${fa} does not join an ${fb}`;
  return (fa ?? fb) === "input"
    ? `${both}: an input joins only an output`
    : `${both}: an output joins only an input`;
}
