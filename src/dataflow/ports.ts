/**
 * Port helpers: node-type port specs with a dataflow signature. An input takes one
 * connection, an output any number.
 */
import type {
  AttachmentLimit,
  Payload,
  PortPlacement,
  PortSpec,
} from "../core/index.js";
import type { DataflowSignature } from "./signature.js";

export interface DataflowPortOptions {
  /** The pin's name, unique among the ports of the node. */
  readonly name?: string;
  readonly label?: string;
  /** Replaces the default: one for an input, unlimited for an output. */
  readonly limit?: AttachmentLimit;
  readonly placement?: PortPlacement;
  /** Extra signature fields, merged with `flow`; a `flow` here is ignored. */
  readonly signature?: { readonly [field: string]: Payload };
}

function flowPort(
  flow: DataflowSignature["flow"],
  type: string,
  limit: AttachmentLimit,
  options: DataflowPortOptions,
): PortSpec {
  const signature: DataflowSignature = { ...options.signature, flow };
  return {
    type,
    signature,
    limit: options.limit ?? limit,
    ...(options.name === undefined ? {} : { name: options.name }),
    ...(options.label === undefined ? {} : { label: options.label }),
    ...(options.placement === undefined
      ? {}
      : { placement: options.placement }),
  };
}

/** An input port spec: signature `{ flow: "input" }` and a limit of one. */
export const inputPort = (
  type: string,
  options: DataflowPortOptions = {},
): PortSpec => flowPort("input", type, 1, options);

/** An output port spec: signature `{ flow: "output" }` and no limit. */
export const outputPort = (
  type: string,
  options: DataflowPortOptions = {},
): PortSpec => flowPort("output", type, "unlimited", options);
