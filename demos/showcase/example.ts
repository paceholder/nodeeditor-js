// The showcase: the README picture. Not a demo of one idea, so it is not in the gallery
// list; it puts the pieces of demos 2 and 5 in one connected graph. A small pump line is
// drawn as SVG and PNG symbols. Cards with HTML controls drive it: a switch runs the pump
// and lights a lamp, number fields set the pump speed and the valve opening. A painted
// tank shows the product level, which the page computes from the two numbers: a toy
// simulation, as a host would run one.
import {
  type Command,
  createCardGeometry,
  createGeometryRegistry,
  createGraphModel,
  createImageSymbolGeometry,
  type NodeId,
  type Payload,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import gaugeUrl from "../02-icons-and-symbols/pictures/gauge.png?url";
import pumpUrl from "../02-icons-and-symbols/pictures/pump.svg?url";
import tankUrl from "../02-icons-and-symbols/pictures/tank.svg?url";
import valveUrl from "../02-icons-and-symbols/pictures/valve.svg?url";
import "../05-node-content/content.css";
import {
  isOn,
  LAMP,
  LEVEL,
  lampLit,
  levelValue,
  SWITCH,
  TANK,
} from "../05-node-content/model.js";
import { attachNodeControls } from "../05-node-content/node-controls.js";
import {
  createLampPainter,
  createTankPainter,
} from "../05-node-content/painters.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";

const PICTURES: Readonly<Record<string, string>> = {
  valve: valveUrl,
  pump: pumpUrl,
  vessel: tankUrl,
  gauge: gaugeUrl,
};

async function resolvePicture(ref: string) {
  const url = PICTURES[ref];
  if (!url) throw new Error(`unknown picture ${ref}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`picture ${ref}: HTTP ${res.status}`);
  return ref === "gauge"
    ? ({ kind: "blob", blob: await res.blob() } as const)
    : ({ kind: "svg", text: await res.text() } as const);
}

const TINT: Readonly<Record<Scheme, string>> = {
  dark: "#c8ccd4",
  light: "#45454f",
};
const LEVEL_COLOUR = "#3d8bd9";

const port = (
  direction: "input" | "output",
  typeKey: string,
  label?: string,
  placement?: { x: number; y: number },
): PortSpec => ({
  direction,
  typeKey,
  ...(label === undefined ? {} : { label }),
  ...(placement === undefined ? {} : { placement }),
});
const flow = (direction: "input" | "output", x: number, y: number) =>
  port(direction, "flow", undefined, { x, y });

// [type, label, width, height, ports, symbol]
const TYPES = [
  // The feed vessel only gives; the product vessel also reports its level on its right.
  ["feed", "Feed vessel", 70, 110, [flow("output", 1, 0.82)], true],
  [
    "store",
    "Product vessel",
    70,
    110,
    [
      flow("input", 0, 0.22),
      flow("output", 1, 0.82),
      port("output", "level", undefined, { x: 1, y: 0.45 }),
    ],
    true,
  ],
  // The pump takes a run signal and a speed on its circle (centre 40, 44, radius 26 of 80).
  [
    "pump",
    "Pump",
    80,
    80,
    [
      flow("input", 0, 0.55),
      flow("output", 1, 0.225),
      port("input", "signal", undefined, { x: 0.38, y: 0.25 }),
      port("input", "level", undefined, { x: 0.5, y: 0.875 }),
    ],
    true,
  ],
  // The valve takes its opening on its top edge.
  [
    "valve",
    "Valve",
    80,
    48,
    [
      flow("input", 0, 0.625),
      flow("output", 1, 0.625),
      port("input", "level", undefined, { x: 0.5, y: 0 }),
    ],
    true,
  ],
  ["gauge", "Gauge", 64, 64, [flow("input", 0, 0.5)], true],
  [SWITCH, "Switch", 150, 76, [port("output", "signal", "out")], false],
  [LAMP, "Lamp", 130, 100, [port("input", "signal", "in")], false],
  [LEVEL, "Level", 150, 76, [port("output", "level", "out")], false],
  [TANK, "Tank", 130, 140, [port("input", "level", "in")], false],
] as const;

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Showcase",
    dir: "showcase",
    description:
      "The README picture: SVG and PNG symbols, canvas-painted content and HTML " +
      "controls in one graph. Each piece has its own demo.",
  });

  const model = createGraphModel();
  for (const [type, label, width, height, ports] of TYPES)
    model.registry.register({
      type,
      label,
      defaultSize: { width, height },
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
  const node = (
    type: string,
    title: string,
    x: number,
    y: number,
    payload?: Payload,
  ): NodeId => {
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
  // Wire the first free output of `from` to the input of `to` with the same port type.
  const wire = (from: NodeId, to: NodeId, typeKey = "flow") => {
    const out = model.reader
      .portsOf(from)
      .find((p) => p.direction === "output" && p.typeKey === typeKey);
    const into = model.reader
      .portsOf(to)
      .find((p) => p.direction === "input" && p.typeKey === typeKey);
    if (!out || !into) throw new Error("no ports to wire");
    seed({
      kind: "connect",
      from: { node: from, port: out.id },
      to: { node: to, port: into.id },
    });
  };

  const feed = node("feed", "Feed tank", 0, 60, { asset: "vessel" });
  const pump = node("pump", "Pump", 150, 90, { asset: "pump" });
  const valve = node("valve", "Valve", 310, 80, { asset: "valve" });
  const product = node("store", "Product tank", 470, 60, { asset: "vessel" });
  const gauge = node("gauge", "Pressure", 650, 190, { asset: "gauge" });
  const run = node(SWITCH, "Pump switch", -60, -170, { on: true });
  const lamp = node(LAMP, "Running", 170, -200);
  const speed = node(LEVEL, "Pump speed", -60, 240, { value: 80 });
  const opening = node(LEVEL, "Valve opening", 340, -150, { value: 60 });
  const tank = node(TANK, "Product level", 640, -10);
  wire(feed, pump);
  wire(pump, valve);
  wire(valve, product);
  wire(product, gauge);
  wire(run, pump, "signal");
  wire(run, lamp, "signal");
  wire(speed, pump, "level");
  wire(opening, valve, "level");
  wire(product, tank, "level");

  // The toy simulation: with the pump running, the product level is the pump speed times
  // the valve opening, read from the controls wired into the pump and the valve.
  const inputOf = (target: NodeId, typeKey: string) =>
    model.reader
      .portsOf(target)
      .filter((p) => p.direction === "input" && p.typeKey === typeKey)
      .flatMap((p) => model.reader.connectionsOfPort(p.id))
      .map((c) => model.reader.getNode(c.from.node))[0];
  const productLevel = () => {
    if (!isOn(inputOf(pump, "signal"))) return 0;
    const s = levelValue(inputOf(pump, "level"));
    const o = levelValue(inputOf(valve, "level"));
    return Math.round((s * o) / 100);
  };

  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type, , , , , symbol] of TYPES) {
    if (symbol) {
      geometry.register(type, createImageSymbolGeometry({ paintedMargin: 22 }));
      painters.nodes.register(type, createImageSymbolPainter());
    } else geometry.register(type, createCardGeometry());
  }
  painters.nodes.register(SWITCH, createCardPainter());
  painters.nodes.register(LEVEL, createCardPainter());
  painters.nodes.register(
    LAMP,
    createLampPainter((n) => lampLit(model, n.id)),
  );
  painters.nodes.register(
    TANK,
    createTankPainter(() => productLevel()),
  );
  const glyph = createPortGlyphPainter({
    labelFont: "11px system-ui, sans-serif",
  });
  painters.portGlyphs.replace("flow", createPortGlyphPainter());
  painters.portGlyphs.replace("signal", glyph);
  painters.portGlyphs.replace("level", glyph);

  const themeFor = (scheme: Scheme): ThemeInput => ({
    ...(scheme === "light" ? LIGHT_EDITOR_THEME : {}),
    iconTint: TINT[scheme],
    typeOverrides: {
      level: { portShape: "square", portFill: LEVEL_COLOUR },
    },
  });
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    assets: { resolve: resolvePicture },
    theme: themeFor(currentScheme()),
    initialFit: true,
    input: { toolOptions: { reconnect: {} } },
  });
  const offScheme = watchScheme((scheme) =>
    view.setTheme(themeFor(scheme), { replace: true }),
  );
  const controls = attachNodeControls(model, view, { visible: true });

  return () => {
    controls.dispose();
    offScheme();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
