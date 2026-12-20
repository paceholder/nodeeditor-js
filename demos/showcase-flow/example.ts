// The second README picture: a data pipeline in the dark theme. It shows what the first
// picture does not: titled groups in their own colours, typed ports with matching wire
// colours, orthogonal wires with rounded corners and a background of dots. Not a demo of
// one idea, so it is not in the gallery list; each piece has its own demo.
import {
  type Command,
  createGeometryRegistry,
  createGraphModel,
  createOrthogonalRouter,
  createRouterRegistry,
  type Endpoint,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  arrowsAtHeads,
  createCardPainter,
  createConnectionPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  defaultDecorations,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import { createDemoPage } from "../shared/page.js";

type Flow = dataflow.DataflowSignature["flow"];

/** Port types and the colour of their ports and wires. */
const COLOURS = {
  frame: "#5aa9f0",
  rows: "#5fd0a0",
  boxes: "#f0b45a",
} as const;
type Kind = keyof typeof COLOURS;
const KINDS = Object.keys(COLOURS) as Kind[];

const port = (flow: Flow, type: Kind, label: string): PortSpec =>
  (flow === "input" ? dataflow.inputPort : dataflow.outputPort)(type, {
    label,
  });

// [type, ports]. Card geometry: a title bar, then one row per port on each side.
const TYPES = [
  ["camera", [port("output", "frame", "frames")]],
  ["labels", [port("output", "rows", "labels")]],
  ["sensor", [port("output", "rows", "rows")]],
  ["denoise", [port("input", "frame", "in"), port("output", "frame", "out")]],
  [
    "detect",
    [
      port("input", "frame", "frames"),
      port("input", "rows", "labels"),
      port("output", "boxes", "boxes"),
    ],
  ],
  ["window", [port("input", "rows", "rows"), port("output", "rows", "stats")]],
  [
    "dashboard",
    [port("input", "boxes", "boxes"), port("input", "rows", "stats")],
  ],
  ["archive", [port("input", "rows", "stats")]],
  ["alert", [port("input", "boxes", "boxes")]],
] as const;

const tint = (kind: Kind, alpha: number) => {
  const hex = COLOURS[kind];
  const [r, g, b] = [1, 3, 5].map((i) =>
    Number.parseInt(hex.slice(i, i + 2), 16),
  );
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};
const frameStyle = (kind: Kind) => ({
  groupFill: tint(kind, 0.17),
  groupStroke: tint(kind, 0.55),
});

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Showcase, dark",
    dir: "showcase-flow",
    description:
      "The second README picture: groups, typed ports, orthogonal wires and a " +
      "background of dots in the dark theme.",
  });

  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
    connectionDirection: dataflow.direction,
  });
  for (const [type, ports] of TYPES)
    model.registry.register({
      type,
      label: type,
      // The title bar, then one 24-unit row per port on the busier side, and some padding.
      defaultSize: {
        width: 150,
        height:
          36 +
          24 *
            Math.max(
              ports.filter((p) => dataflow.flowOf(p) === "input").length,
              ports.filter((p) => dataflow.flowOf(p) === "output").length,
            ),
      },
      ports: () => ports,
    });

  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (type: string, title: string, x: number, y: number): NodeId => {
    const id = seed({
      kind: "createNode",
      type,
      title,
      position: { x, y },
    }).nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const end = (
    id: NodeId,
    label: string,
    flow: Flow,
  ): { endpoint: Endpoint; type: string } => {
    const found = model.reader
      .portsOf(id)
      .find((p) => dataflow.flowOf(p) === flow && p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { endpoint: { node: id, port: found.id }, type: found.type };
  };
  const wire = (from: NodeId, out: string, to: NodeId, into: string) => {
    const source = end(from, out, "output");
    seed({
      kind: "connect",
      ends: [source.endpoint, end(to, into, "input").endpoint],
      connectionKind: source.type,
    });
  };
  const group = (title: string, nodes: readonly NodeId[], style: string) =>
    seed({ kind: "groupNodes", nodes, title, style });

  const camera = node("camera", "Camera", 0, 0);
  const labels = node("labels", "Class labels", 0, 130);
  const sensor = node("sensor", "Sensor log", 0, 290);
  const denoise = node("denoise", "Denoise", 290, 0);
  const detect = node("detect", "Detect objects", 540, 30);
  const windowed = node("window", "Rolling window", 400, 290);
  const dashboard = node("dashboard", "Dashboard", 880, 110);
  const archive = node("archive", "Archive", 880, 280);
  const alert = node("alert", "Alert rule", 880, -70);
  wire(camera, "frames", denoise, "in");
  wire(denoise, "out", detect, "frames");
  wire(labels, "labels", detect, "labels");
  wire(sensor, "rows", windowed, "rows");
  wire(detect, "boxes", dashboard, "boxes");
  wire(detect, "boxes", alert, "boxes");
  wire(windowed, "stats", dashboard, "stats");
  wire(windowed, "stats", archive, "stats");
  group("Ingest", [camera, labels, sensor], "ingest");
  group("Transform", [denoise, detect, windowed], "transform");
  group("Output", [dashboard, archive], "output");

  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of TYPES) {
    geometry.register(type, dataflow.card());
    painters.nodes.register(type, createCardPainter());
  }
  const glyph = createPortGlyphPainter();
  const routers = createRouterRegistry();
  const router = createOrthogonalRouter({ cornerRadius: 8 });
  for (const kind of KINDS) {
    painters.portGlyphs.replace(kind, glyph);
    painters.connections.replace(kind, createConnectionPainter({}));
    routers.register(kind, router);
  }

  // Each kind colours its ports and its wires: one port type and one connection kind each.
  const ports = (kind: Kind) => ({ portFill: COLOURS[kind] });
  const wires = (kind: Kind) => ({ connectionColor: COLOURS[kind] });
  const theme: ThemeInput = {
    gridPattern: "dots",
    gridMarkColor: "#373e49",
    portTypeOverrides: {
      frame: ports("frame"),
      rows: ports("rows"),
      boxes: ports("boxes"),
    },
    connectionKindOverrides: {
      frame: wires("frame"),
      rows: wires("rows"),
      boxes: wires("boxes"),
    },
    groupStyles: {
      ingest: frameStyle("frame"),
      transform: frameStyle("rows"),
      output: frameStyle("boxes"),
    },
  };
  const view = mountView(page.editor, {
    model,
    decorations: { ...defaultDecorations, connection: arrowsAtHeads },
    geometry,
    painters,
    routers,
    theme,
    initialFit: true,
  });

  return () => {
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
