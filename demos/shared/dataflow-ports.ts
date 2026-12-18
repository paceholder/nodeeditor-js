// Input and output ports for the demos that show a flow of data. The library has no
// input or output: a port carries a free signature, and the app decides what it means.
// These helpers write the signature `{ flow: "input" }` or `{ flow: "output" }` and give
// the default policy a rule that joins an output to an input. They stand in for the
// optional dataflow entry point that comes in a later change.
import type {
  PortPlacement,
  PortRecord,
  PortSpec,
} from "@paceholder/nodeeditor-js";

export type Flow = "input" | "output";

interface PortOptions {
  readonly label?: string;
  readonly placement?: PortPlacement;
}

/** An input takes one connection. */
export const inputPort = (
  type: string,
  options: PortOptions = {},
): PortSpec => ({
  type,
  signature: { flow: "input" },
  limit: 1,
  ...options,
});

/** An output takes any number of connections. */
export const outputPort = (
  type: string,
  options: PortOptions = {},
): PortSpec => ({
  type,
  signature: { flow: "output" },
  ...options,
});

/** An input or an output port, by the word. */
export const flowPort = (
  flow: Flow,
  type: string,
  options: PortOptions = {},
): PortSpec => (flow === "input" ? inputPort : outputPort)(type, options);

/** The flow a port's signature names, if any. */
export function flowOf(port: Pick<PortRecord, "signature">): Flow | undefined {
  const s = port.signature;
  if (typeof s !== "object" || s === null || Array.isArray(s)) return undefined;
  const flow = (s as { readonly flow?: unknown }).flow;
  return flow === "input" || flow === "output" ? flow : undefined;
}

/**
 * The card's `sideOf` rule: inputs on the left, outputs on the right. A port with no flow
 * is left to the card's default.
 */
export function flowSideOf(
  port: Pick<PortRecord, "signature">,
): "left" | "right" | undefined {
  const flow = flowOf(port);
  return flow === "input" ? "left" : flow === "output" ? "right" : undefined;
}

/**
 * The `compatible` rule for the default policy: equal types, and one end an output and the
 * other an input. It answers the same for both orders, so a wire may be drawn from either.
 */
export function outputToInput(
  first: PortRecord,
  second: PortRecord,
): true | string {
  if (first.type !== second.type) {
    return `A ${first.type} port cannot join a ${second.type} port`;
  }
  const a = flowOf(first);
  const b = flowOf(second);
  if (a === b)
    return `Both are ${a ?? "plain"} ports; join an output to an input`;
  if (a === undefined || b === undefined) return "Join an output to an input";
  return true;
}
