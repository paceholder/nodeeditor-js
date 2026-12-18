// The model both views show: one card type and a grid of nodes chained left to right.
import {
  type Command,
  createDefaultConnectionPolicy,
  createGraphModel,
  type Endpoint,
  type GraphModel,
  type NodeId,
} from "@paceholder/nodeeditor-js";
import {
  inputPort,
  outputPort,
  outputToInput,
} from "../shared/dataflow-ports.js";

/** Four node types that differ only in colour (see `CARD_COLOURS`); nodes take them in turn. */
export const CARD_TYPES = [
  "step-blue",
  "step-green",
  "step-amber",
  "step-violet",
] as const;

/** One card colour per type, set through the theme's per-type overrides. */
export const CARD_COLOURS = {
  "step-blue": {
    nodeFill: "#3b6ea8",
    nodeStroke: "#8fb6e6",
    textColor: "#ffffff",
  },
  "step-green": {
    nodeFill: "#3f8a63",
    nodeStroke: "#8fd0ae",
    textColor: "#ffffff",
  },
  "step-amber": {
    nodeFill: "#a8742f",
    nodeStroke: "#e6c48a",
    textColor: "#ffffff",
  },
  "step-violet": {
    nodeFill: "#7656a8",
    nodeStroke: "#bda6e6",
    textColor: "#ffffff",
  },
} as const;

export function createMinimapModel(): GraphModel {
  const model = createGraphModel({
    connectionPolicy: createDefaultConnectionPolicy({
      compatible: outputToInput,
    }),
  });
  for (const type of CARD_TYPES) {
    model.registry.register({
      type,
      label: "Step",
      defaultSize: { width: 140, height: 64 },
      ports: () => [
        inputPort("data", { label: "in" }),
        outputPort("data", { label: "out" }),
      ],
    });
  }
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const end = (id: NodeId, label: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const columns = 8;
  const rows = 5;
  let previous: NodeId | undefined;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const id = seed({
        kind: "createNode",
        type: CARD_TYPES[(row + col) % CARD_TYPES.length] ?? CARD_TYPES[0],
        title: `Step ${row * columns + col + 1}`,
        position: { x: col * 230, y: row * 130 + (col % 2) * 30 },
      }).nodes[0];
      if (id === undefined) throw new Error("a node was not created");
      if (previous !== undefined && col > 0) {
        seed({
          kind: "connect",
          ends: [end(previous, "out"), end(id, "in")],
        });
      }
      previous = id;
    }
  }
  return model;
}
