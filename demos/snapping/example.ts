// Snapping. A dragged symbol lines its ports up with the ports around it, so the
// pipes between them run straight, or puts a port exactly on another one. Both are tool
// options; `snapMode` chooses between lining up and the grid, and `portSnapping` works
// with either. `holdToConnect` joins ports that are held together for a moment.
import {
  type Command,
  createGeometryRegistry,
  createGraphModel,
  createImageSymbolGeometry,
  createOrthogonalRouter,
  createRouterRegistry,
  type NodeId,
} from "@paceholder/nodeeditor-js";
import {
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  mountView,
} from "@paceholder/nodeeditor-js/view";
import { addCheckbox, addSlider } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDistancePreview } from "./preview.js";
import { pictureOf, SYMBOLS } from "./symbols.js";

const GRID = 20;
const REACH = 2;
const RADIUS_PX = 12;

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Snapping",
    dir: "snapping",
    description:
      "Drag a symbol and its ports line up with the ports around it, so pipes run " +
      "straight. Hold two ports together for a moment and they are connected.",
    tryThis: [
      "Drag the pump under the tank until the pipe is straight.",
      "Drag the loose valve until one of its ports meets another, and wait for the outline to fill: they are connected.",
      "Pull the valve away, before or after releasing: the pipe follows.",
      "Hold `Alt` to drag freely.",
    ],
  });

  const model = createGraphModel();
  for (const s of SYMBOLS) {
    model.registry.register({
      type: s.type,
      label: s.label,
      defaultSize: { width: s.width, height: s.height },
      ports: () => s.ports,
    });
  }

  // A small circuit, left a little crooked so there is something to straighten.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (type: string, x: number, y: number): NodeId => {
    const id = seed({
      kind: "createNode",
      type,
      position: { x, y },
      payload: { asset: type },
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
  const pipe = (from: NodeId, a: number, to: NodeId, b: number) =>
    seed({ kind: "connect", ends: [end(from, a), end(to, b)] });

  const tank = node("tank", 0, 0);
  const pump = node("pump", 16, 130);
  const exchanger = node("exchanger", 170, 14);
  const valve = node("valve", 186, 140);
  node("valve", 90, 220);
  node("tank", 310, 110);
  pipe(tank, 1, pump, 0);
  pipe(tank, 2, exchanger, 2);
  pipe(exchanger, 1, valve, 0);

  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const s of SYMBOLS) {
    geometry.register(s.type, createImageSymbolGeometry());
    painters.nodes.register(s.type, createImageSymbolPainter());
  }
  painters.portGlyphs.replace("pipe", createPortGlyphPainter());
  const routers = createRouterRegistry({
    default: createOrthogonalRouter({ cornerRadius: 4 }),
  });

  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    routers,
    initialFit: { maxZoom: 2 },
    assets: {
      resolve: async (ref) => ({ kind: "svg", text: pictureOf(ref) }) as const,
    },
    theme: { gridSpacing: GRID },
    interaction: {
      snapMode: "alignment",
      alignmentReach: REACH,
      portSnapping: { radiusPx: RADIUS_PX },
      holdToConnect: {},
      gridStep: GRID,
    },
  });

  // Lining up and the grid are one setting, so ticking one unticks the other.
  const settings = page.section("settings");
  let reach = REACH;
  let together = true;
  let radiusPx = RADIUS_PX;
  const preview = createDistancePreview(view, model, () => ({
    reach,
    radiusPx,
  }));
  const align = addCheckbox(
    settings,
    "Line up ports",
    "A guide shows which ports are level.",
    true,
    (on) => {
      grid.checked = false;
      view.setInteractionOptions({ snapMode: on ? "alignment" : "free" });
      view.element.focus();
    },
  );
  const grid = addCheckbox(
    settings,
    "Snap to grid",
    "Instead of lining up ports.",
    false,
    (on) => {
      align.checked = false;
      view.setInteractionOptions({ snapMode: on ? "grid" : "free" });
      view.element.focus();
    },
  );
  addSlider(
    settings,
    "Line-up reach",
    "How far away a port may be, in symbol sizes.",
    { min: 0.5, max: 5, step: 0.5 },
    REACH,
    (value) => `${value}×`,
    (alignmentReach) => {
      reach = alignmentReach;
      view.setInteractionOptions({ alignmentReach });
      preview.show("reach");
    },
  );
  const applyPortSnapping = () =>
    view.setInteractionOptions({
      portSnapping: together ? { radiusPx } : false,
    });
  addCheckbox(
    settings,
    "Snap ports together",
    "Puts a port on a port that faces another way.",
    together,
    (on) => {
      together = on;
      applyPortSnapping();
      view.element.focus();
    },
  );
  addSlider(
    settings,
    "Snap distance",
    "How close a port must come to another.",
    { min: 4, max: 40, step: 2 },
    radiusPx,
    (value) => `${value} px`,
    (value) => {
      radiusPx = value;
      applyPortSnapping();
      preview.show("radiusPx");
    },
  );
  addCheckbox(
    settings,
    "Hold to connect",
    "Keep two ports together for a moment to connect them.",
    true,
    (on) => {
      view.setInteractionOptions({ holdToConnect: on ? {} : false });
      view.element.focus();
    },
  );

  return () => {
    preview.dispose();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
