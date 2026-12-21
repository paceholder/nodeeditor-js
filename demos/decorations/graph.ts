// The demo's model: data wires that run one way, links that run both ways and notes with no
// direction. Which way a wire runs is the model's connection direction policy, read from the
// two ports; nothing is stored on the wire.
import {
  type Command,
  type ConnectionDirectionPolicy,
  createGraphModel,
  type Endpoint,
  type GraphModel,
  type NodeGeometry,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

/** A port that may stay free reads `{ required: true }` in its signature when it may not. */
const input = (label: string, required = false): PortSpec =>
  dataflow.inputPort("data", {
    label,
    ...(required ? { signature: { required: true } } : {}),
  });
const output = (label: string): PortSpec =>
  dataflow.outputPort("data", { label });
// Ports without a flow; the label picks the card side (see LINK_SIDES).
const link = (label: string): PortSpec => ({
  type: "link",
  label,
  limit: "unlimited",
});
const note = (label: string): PortSpec => ({
  type: "note",
  label,
  limit: "unlimited",
});

/** The side of each port without a flow, by its label. */
const LINK_SIDES: Readonly<Record<string, "left" | "right" | "bottom">> = {
  link: "bottom",
  peer: "right",
  note: "bottom",
  about: "left",
};

// Each type with its rows: the most ports on its left or right side, plus one for the label
// of a port on the bottom, which is drawn above it, inside the card.
const TYPES = [
  ["source", "Source", 1, [output("out")]],
  ["filter", "Filter", 2, [input("in", true), output("out"), link("link")]],
  ["sink", "Sink", 3, [input("in", true), input("aux", true), note("note")]],
  ["peer", "Peer", 1, [link("peer")]],
  ["comment", "Comment", 1, [note("about")]],
] as const;

/** The card's 28 title bar, 18 down to the first row's centre, 24 per row, 18 below the last. */
const heightFor = (rows: number) => 28 + 18 + 24 * (rows - 1) + 18;

export const NODE_TYPES = TYPES.map(([type]) => type);

/** The card every type uses: inputs left, outputs right, the rest by LINK_SIDES. */
export const createDecorationsCard = (): NodeGeometry =>
  dataflow.card({
    sideOf: (port) => LINK_SIDES[port.label ?? ""] ?? "bottom",
  });

/** Output to input one way (the dataflow rule); link to link both ways; a note has none. */
const direction: ConnectionDirectionPolicy = (n) =>
  dataflow.direction(n) ??
  (n.ports[0].type === "link" ? { way: "both" } : undefined);

export interface DecorationsGraph {
  readonly model: GraphModel;
  readonly filter: NodeId;
  readonly sink: NodeId;
}

export function createDecorationsGraph(): DecorationsGraph {
  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
    connectionDirection: direction,
  });
  for (const [type, label, rows, ports] of TYPES)
    model.registry.register({
      type,
      label,
      defaultSize: { width: 130, height: heightFor(rows) },
      ports: () => ports,
    });

  // Starting content, outside the undo history.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (type: string, x: number, y: number): NodeId => {
    const title = TYPES.find(([t]) => t === type)?.[1] ?? type;
    const id = seed({ kind: "createNode", type, title, position: { x, y } })
      .nodes[0];
    if (id === undefined) throw new Error(`${type} was not created`);
    return id;
  };
  const end = (id: NodeId, label: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const wire = (a: Endpoint, b: Endpoint) =>
    seed({ kind: "connect", ends: [a, b] });

  const source = node("source", 0, 80);
  const filter = node("filter", 230, 60);
  const sink = node("sink", 470, 60);
  const peer = node("peer", 30, 270);
  const comment = node("comment", 640, 270);
  wire(end(source, "out"), end(filter, "in"));
  // Drawn from the input: the arrow still points at the input.
  wire(end(sink, "in"), end(filter, "out"));
  wire(end(filter, "link"), end(peer, "peer"));
  wire(end(comment, "about"), end(sink, "note"));
  seed({ kind: "updateNode", node: filter, status: { level: "warning" } });
  seed({ kind: "updateNode", node: peer, status: { level: "error" } });
  return { model, filter, sink };
}
