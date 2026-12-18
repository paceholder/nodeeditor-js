/**
 * A small dataflow model for the tests of this entry: a source with one output, a sink with
 * one input, a mixer with two inputs and an output, a node whose inputs and output interleave
 * with a port without a flow, and a plain node with two ports without a flow. Imports only the core entry, as an app would.
 */
import {
  type ConnectionPolicy,
  createGraphModel,
  createNodeTypeRegistry,
  type Endpoint,
  type ExecuteResult,
  type GraphModel,
  type NodeId,
} from "../core/index.js";
import { inputPort, outputPort } from "./ports.js";

export function dataflowModel(connectionPolicy?: ConnectionPolicy): GraphModel {
  const registry = createNodeTypeRegistry();
  const size = { width: 140, height: 80 };
  registry.register({
    type: "source",
    label: "Source",
    defaultSize: size,
    ports: () => [outputPort("signal", { name: "out", label: "out" })],
  });
  registry.register({
    type: "sink",
    label: "Sink",
    defaultSize: size,
    ports: () => [inputPort("signal", { name: "in", label: "in" })],
  });
  registry.register({
    type: "mixer",
    label: "Mixer",
    defaultSize: size,
    ports: () => [
      inputPort("signal", { name: "a", label: "a" }),
      inputPort("signal", { name: "b", label: "b" }),
      outputPort("signal", { name: "sum", label: "sum" }),
    ],
  });
  registry.register({
    type: "interleaved",
    label: "Interleaved",
    defaultSize: size,
    ports: () => [
      inputPort("signal", { name: "a" }),
      outputPort("signal", { name: "sum" }),
      inputPort("signal", { name: "b" }),
      { type: "signal", name: "note" },
    ],
  });
  registry.register({
    type: "plain",
    label: "Plain",
    defaultSize: size,
    ports: () => [
      { type: "signal", name: "x", label: "x" },
      { type: "signal", name: "y", label: "y" },
    ],
  });
  return createGraphModel({
    registry,
    ...(connectionPolicy ? { connectionPolicy } : {}),
  });
}

/** Create a node of a registered type and return its ID. */
export function add(model: GraphModel, type: string): NodeId {
  const result = model.createNode(type, { x: 0, y: 0 });
  if (result.status !== "accepted" || result.nodeId === undefined)
    throw new Error(`could not create ${type}`);
  return result.nodeId;
}

/** The end on the port of `node` with the given name. */
export function pin(model: GraphModel, node: NodeId, name: string): Endpoint {
  const port = model.reader.portsOf(node).find((p) => p.name === name);
  if (!port) throw new Error(`no port ${name}`);
  return { node, port: port.id };
}

/** The rejection code of a result, or its status when it was not rejected. */
export const codeOf = (result: ExecuteResult): string =>
  result.status === "rejected" ? result.rejection.code : result.status;

/** The rejection message of a result, or an empty string. */
export const messageOf = (result: ExecuteResult): string =>
  result.status === "rejected" ? result.rejection.message : "";
