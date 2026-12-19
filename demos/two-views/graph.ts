// The one model both views show: three node types and a small seeded graph.
import {
  type Command,
  createGraphModel,
  type Endpoint,
  type GraphModel,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

type Flow = dataflow.DataflowSignature["flow"];

const port = (flow: Flow, label: string): PortSpec =>
  (flow === "input" ? dataflow.inputPort : dataflow.outputPort)("data", {
    label,
  });

// Card geometry: a 28-unit title bar, then one 24-unit row per port on each side.
export const NODE_TYPES = [
  ["input", "Input", 64, [port("output", "out")]],
  ["scale", "Scale", 64, [port("input", "in"), port("output", "out")]],
  [
    "sum",
    "Sum",
    88,
    [port("input", "a"), port("input", "b"), port("output", "out")],
  ],
] as const;

export function createDemoModel(): GraphModel {
  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
    connectionDirection: dataflow.direction,
  });
  for (const [type, label, height, ports] of NODE_TYPES) {
    model.registry.register({
      type,
      label,
      defaultSize: { width: 140, height },
      ports: () => ports,
    });
  }

  // Starting content, applied with `history: "skip"` so it is not an undo step.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (type: string, title: string, x: number, y: number): NodeId => {
    const id = seed({ kind: "createNode", type, title, position: { x, y } })
      .nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const end = (id: NodeId, label: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const inputA = node("input", "Input A", 0, 0);
  const inputB = node("input", "Input B", 0, 140);
  const scale = node("scale", "Scale", 210, 0);
  const sum = node("sum", "Sum", 420, 50);
  seed({ kind: "connect", ends: [end(inputA, "out"), end(scale, "in")] });
  seed({ kind: "connect", ends: [end(scale, "out"), end(sum, "a")] });
  seed({ kind: "connect", ends: [end(inputB, "out"), end(sum, "b")] });
  return model;
}
