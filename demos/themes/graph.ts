// The model of the demo: three node types, a pump symbol and a small seeded graph.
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
    name: label,
    label,
  });

/** The pump is a symbol node: an SVG picture that takes the theme's icon tint. */
export const PUMP_TYPE = "pump";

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
  model.registry.register({
    type: PUMP_TYPE,
    label: "Pump",
    defaultSize: { width: 80, height: 80 },
    ports: () => [
      // Named, not labelled: a label would be drawn over the picture.
      dataflow.inputPort("data", { name: "in", placement: { x: 0, y: 0.55 } }),
      dataflow.outputPort("data", {
        name: "out",
        placement: { x: 1, y: 0.225 },
      }),
    ],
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
  const end = (id: NodeId, name: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.name === name);
    if (!found) throw new Error(`no port ${name}`);
    return { node: id, port: found.id };
  };
  const inputA = node("input", "Input A", 0, 0);
  const inputB = node("input", "Input B", 0, 140);
  const scale = node("scale", "Scale", 210, 0);
  const sum = node("sum", "Sum", 420, 50);
  seed({ kind: "connect", ends: [end(inputA, "out"), end(scale, "in")] });
  seed({ kind: "connect", ends: [end(scale, "out"), end(sum, "a")] });
  seed({ kind: "connect", ends: [end(inputB, "out"), end(sum, "b")] });
  const pumpNode = seed({
    kind: "createNode",
    type: PUMP_TYPE,
    title: "Pump",
    position: { x: 640, y: 70 },
    payload: { asset: "pump" },
  }).nodes[0];
  if (pumpNode === undefined) throw new Error("the pump was not created");
  seed({ kind: "connect", ends: [end(sum, "out"), end(pumpNode, "in")] });
  return model;
}
