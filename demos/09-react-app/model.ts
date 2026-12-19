// The graph of the React demo: three "Value" nodes that hold a channel value (0 to 255)
// in their payload, wired to a "Colour" node. Plain library calls; nothing here is React.
import {
  type Command,
  createGeometryRegistry,
  createGraphModel,
  type GeometryRegistry,
  type GraphModel,
  type NodeId,
  type NodeRecord,
  type Payload,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  arrowsAtHeads,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  type DecorationPolicy,
  defaultDecorations,
  type PainterRegistries,
} from "@paceholder/nodeeditor-js/view";

/** The number a Value node holds, read from its payload. */
export function nodeValue(node: NodeRecord | undefined): number {
  const payload = node?.payload;
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    return 0;
  const value = (payload as { readonly [key: string]: unknown }).value;
  return typeof value === "number" ? value : 0;
}

/** The slider colour a Value node asks for in its payload, if any. */
export function nodeAccent(node: NodeRecord | undefined): string | undefined {
  const payload = node?.payload;
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    return undefined;
  const accent = (payload as { readonly [key: string]: unknown }).accent;
  return typeof accent === "string" ? accent : undefined;
}

/** The node's payload with `value` replaced, other fields kept. */
export function withValue(node: NodeRecord, value: number): Payload {
  const payload = node.payload;
  const base =
    payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : {};
  return { ...base, value };
}

export interface Demo {
  readonly model: GraphModel;
  readonly geometry: GeometryRegistry;
  readonly painters: PainterRegistries;
  /** An arrow where each wire points, and the default status border. */
  readonly decorations: DecorationPolicy;
}

export function createDemo(): Demo {
  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
    connectionDirection: dataflow.direction,
  });
  model.registry.register({
    type: "value",
    label: "Value",
    // Room under the title for the slider that React draws over the body.
    defaultSize: { width: 180, height: 84 },
    ports: () => [dataflow.outputPort("data", { label: "out" })],
  });
  model.registry.register({
    type: "colour",
    label: "Colour",
    // Room for the React readout: one 24-unit row per input, then the swatch.
    defaultSize: { width: 240, height: 148 },
    ports: () => [
      dataflow.inputPort("data", { label: "r" }),
      dataflow.inputPort("data", { label: "g" }),
      dataflow.inputPort("data", { label: "b" }),
    ],
  });

  // Starting content, applied with `history: "skip"` so it is not an undo step.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (
    type: string,
    title: string,
    x: number,
    y: number,
    payload?: { readonly value: number; readonly accent: string },
  ) => {
    const id = seed({
      kind: "createNode",
      type,
      title,
      position: { x, y },
      ...(payload === undefined ? {} : { payload }),
    }).nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const port = (id: NodeId, label: string) => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const red = node("value", "Red", 0, 0, { value: 230, accent: "#d9534f" });
  const green = node("value", "Green", 0, 120, {
    value: 140,
    accent: "#4caf6a",
  });
  const blue = node("value", "Blue", 0, 240, { value: 60, accent: "#4a7fd6" });
  const colour = node("colour", "Colour", 300, 90);
  seed({ kind: "connect", ends: [port(red, "out"), port(colour, "r")] });
  seed({ kind: "connect", ends: [port(green, "out"), port(colour, "g")] });
  seed({ kind: "connect", ends: [port(blue, "out"), port(colour, "b")] });

  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const type of ["value", "colour"]) {
    geometry.register(type, dataflow.card());
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace(
    "data",
    createPortGlyphPainter({ labelFont: "11px system-ui, sans-serif" }),
  );
  const decorations: DecorationPolicy = {
    ...defaultDecorations,
    connection: arrowsAtHeads,
  };
  return { model, geometry, painters, decorations };
}
