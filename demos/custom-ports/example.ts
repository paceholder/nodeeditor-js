// Custom ports. A port's type decides how it looks, on every node alike, and which ports it
// fits. Here four types carry water, power, heat and signals through a coffee machine. Round
// and square ports are theme values; the other two shapes are drawn by the app's own glyph.
import {
  type Command,
  createCardGeometry,
  createDefaultConnectionPolicy,
  createGeometryRegistry,
  createGraphModel,
  createImageSymbolGeometry,
  createOrthogonalRouter,
  createRouteRegistry,
  type NodeId,
} from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import { createDemoPage } from "../shared/page.js";
import { createPathGlyph, DIAMOND, TRIANGLE } from "./path-glyph.js";
import { pictureOf, SIZE, SYMBOLS } from "./symbols.js";

const COLOURS = {
  water: "#3d8fd9",
  power: "#e0a030",
  heat: "#d9534f",
  signal: "#9b6bd3",
} as const;

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Custom ports",
    dir: "custom-ports",
    description:
      "Water, power, heat and signals each have a port shape and colour of their own, the " +
      "same on every part. A port is empty while free and solid once connected.",
    tryThis: [
      "Connect the boiler to the cup. Then try a port of another shape: it does not fit.",
      "Drag the pump, the round part: a guide shows when its ports are level with others.",
      "Drag the cup until its port snaps onto the boiler's right port: they overlap exactly.",
    ],
  });

  // 1. The model. Ports of one type connect, and the wire takes the type as its kind.
  const model = createGraphModel({
    connectionPolicy: createDefaultConnectionPolicy({ kindOf: (a) => a.type }),
  });
  for (const s of SYMBOLS) {
    model.registry.register({
      type: s.type,
      label: s.label,
      defaultSize: { width: SIZE, height: SIZE },
      ports: () => s.ports,
    });
  }
  model.registry.register({
    type: "controller",
    label: "Controller",
    defaultSize: { width: 130, height: 50 },
    ports: () => [
      { type: "signal", name: "out", placement: { x: 0, y: 0.68 } },
      { type: "signal", name: "in", placement: { x: 1, y: 0.68 } },
    ],
  });

  // 2. Starting content, applied with `history: "skip"` so it is not an undo step.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (type: string, x: number, y: number, title?: string): NodeId => {
    const id = seed({
      kind: "createNode",
      type,
      position: { x, y },
      payload: { asset: type },
      ...(title ? { title } : {}),
    }).nodes[0];
    if (id === undefined) throw new Error(`${type} was not created`);
    return id;
  };
  // Ports are numbered in the order the type lists them.
  const end = (node: NodeId, index: number) => {
    const port = model.reader.portsOf(node)[index];
    if (!port) throw new Error(`no port ${index}`);
    return { node, port: port.id };
  };
  const wire = (from: NodeId, a: number, to: NodeId, b: number) =>
    seed({ kind: "connect", ends: [end(from, a), end(to, b)] });

  const tank = node("tank", 0, 8);
  const pump = node("pump", 140, 0);
  const boiler = node("boiler", 320, 0);
  const supply = node("supply", 132, 150);
  const heater = node("heater", 320, 150);
  node("cup", 450, 60);
  const controller = node("controller", 230, -110, "Controller");
  wire(tank, 0, pump, 0);
  wire(pump, 1, boiler, 0);
  wire(supply, 1, pump, 2);
  wire(supply, 0, heater, 1);
  wire(heater, 0, boiler, 2);
  wire(controller, 0, pump, 3);
  wire(boiler, 3, controller, 1);

  // 3. How it looks. One glyph per port type, whatever the node is.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const s of SYMBOLS) {
    geometry.register(s.type, createImageSymbolGeometry());
    painters.nodes.register(s.type, createImageSymbolPainter());
  }
  geometry.register("controller", createCardGeometry());
  painters.nodes.register("controller", createCardPainter());
  painters.portGlyphs.register("water", createPortGlyphPainter());
  painters.portGlyphs.register("power", createPortGlyphPainter());
  painters.portGlyphs.register("heat", createPathGlyph(DIAMOND));
  painters.portGlyphs.register("signal", createPathGlyph(TRIANGLE));
  const theme: ThemeInput = {
    portRadius: 5,
    portTypeOverrides: {
      water: { portFill: COLOURS.water },
      power: { portFill: COLOURS.power, portShape: "square" },
      heat: { portFill: COLOURS.heat, portRadius: 7 },
      signal: { portFill: COLOURS.signal, portRadius: 7 },
    },
    // A wire's kind is the type of its ports.
    connectionKindOverrides: Object.fromEntries(
      Object.entries(COLOURS).map(([kind, connectionColor]) => [
        kind,
        { connectionColor },
      ]),
    ),
  };

  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    routes: createRouteRegistry({
      default: createOrthogonalRouter({ cornerRadius: 4 }),
    }),
    initialFit: { maxZoom: 2 },
    assets: {
      resolve: async (ref) => ({ kind: "svg", text: pictureOf(ref) }) as const,
    },
    theme,
    input: {
      toolOptions: {
        snapMode: "alignment",
        portSnapping: {},
        reconnect: {},
      },
    },
  });

  return () => {
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
