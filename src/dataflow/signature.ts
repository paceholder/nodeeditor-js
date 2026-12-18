/**
 * The dataflow signature: a port is an input when its signature is an object whose `flow` is
 * `"input"`, an output when it is `"output"`, and has no flow otherwise. Core stores the
 * signature and never reads it; only this layer gives the two words a meaning.
 */
import type { Payload } from "../core/index.js";

/** The signature the port helpers write; an app may add fields of its own. */
export interface DataflowSignature {
  readonly flow: "input" | "output";
  readonly [field: string]: Payload;
}

/** The flow a port's signature names, or undefined for a port without one. */
export function flowOf(port: {
  readonly signature?: Payload;
}): "input" | "output" | undefined {
  const s = port.signature;
  if (typeof s !== "object" || s === null || Array.isArray(s)) return undefined;
  const flow = (s as { readonly [field: string]: Payload }).flow;
  return flow === "input" || flow === "output" ? flow : undefined;
}
