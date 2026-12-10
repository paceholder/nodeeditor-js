// Demo 3: connections. How a wire's path is shaped (curved or orthogonal), editing the
// segments of an orthogonal wire, pulling a wire's end onto another port, and connection
// kinds that look different. Routing, route editing and painting are three separate
// registrations keyed by the connection kind.
import {
  type Command,
  type ConnectionRouter,
  createBezierRouter,
  createCardGeometry,
  createGeometryRegistry,
  createGraphModel,
  createOrthogonalRouter,
  createRouteRegistry,
  type Endpoint,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createConnectionPainter,
  createOrthogonalSegmentEditor,
  createPainterRegistries,
  createPortGlyphPainter,
  createRouteEditorRegistry,
  DEFAULT_KEYMAP,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import { addCheckbox, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";
import { describeWireChange, routeText, wireName } from "./describe-wire.js";
import { addRadios, lineSample } from "./panel-parts.js";

// The three connection kinds. "default" is the kind the default policy gives a new wire.
const KINDS = ["default", "control", "bus"] as const;
// Green, so a control wire does not read as selected (the selection is orange).
const CONTROL_COLOUR = "#4fb286";
const CONTROL_DASH = [3, 2] as const;
const BUS_WIDTH = 4;

type Routing = "curved" | "orthogonal";
type EmptyDrop = "cancel" | "delete";

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Connections",
    dir: "03-connections",
    description:
      "Wires of three kinds, each with its own line style. The routing setting shapes " +
      "every wire as a curve or with horizontal and vertical segments; a selected " +
      "orthogonal wire can be reshaped segment by segment, and with reconnect on, " +
      "dragging near a wire's end moves that end to another port.",
    tryThis: [
      "Switch routing to orthogonal: every wire is redrawn at once, and nothing is added to the undo history.",
      "Click a wire to select it, then drag one of its square grips sideways. Drag the " +
        "diamond on a long segment to break it into a step. Double-click a filled grip to free it.",
      "Drag the Output end of the Merge → Output wire (near Output) and drop it on the " +
        "free port of Monitor.",
      "Pull a wire's end off and drop it on empty space, once with each on empty drop " +
        "setting: the wire stays, or is deleted.",
      `Undo any of these with \`${mod}+Z\`.`,
    ],
  });

  // 1. The model: one port type, so any output may feed any free input (an input takes
  // one wire by default).
  const model = createGraphModel();
  const port = (direction: "input" | "output", label: string): PortSpec => ({
    direction,
    typeKey: "data",
    label,
  });
  // Card geometry: a 28-unit title bar, then one 24-unit row per port on each side.
  const types = [
    ["input", "Input", 64, [port("output", "out")]],
    [
      "splitter",
      "Splitter",
      88,
      [port("input", "in"), port("output", "left"), port("output", "right")],
    ],
    ["stage", "Stage", 64, [port("input", "in"), port("output", "out")]],
    [
      "merge",
      "Merge",
      88,
      [port("input", "a"), port("input", "b"), port("output", "out")],
    ],
    ["output", "Output", 64, [port("input", "in")]],
  ] as const;
  for (const [type, label, height, ports] of types) {
    model.registry.register({
      type,
      label,
      defaultSize: { width: 120, height },
      ports: () => ports,
    });
  }

  // 2. Starting content, outside the undo history. `connectionKind` sets each wire's kind.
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
  const wire = (from: Endpoint, to: Endpoint, connectionKind: string) =>
    seed({ kind: "connect", from, to, connectionKind });
  const input = node("input", "Input", 0, 112);
  const splitter = node("splitter", "Splitter", 200, 100);
  const left = node("stage", "Left", 420, 20);
  const right = node("stage", "Right", 420, 190);
  const merge = node("merge", "Merge", 640, 100);
  const output = node("output", "Output", 860, 112);
  node("output", "Monitor", 860, 270);
  wire(end(input, "out"), end(splitter, "in"), "bus");
  wire(end(splitter, "left"), end(left, "in"), "default");
  wire(end(splitter, "right"), end(right, "in"), "control");
  wire(end(left, "out"), end(merge, "a"), "default");
  wire(end(right, "out"), end(merge, "b"), "control");
  wire(end(merge, "out"), end(output, "in"), "bus");

  // 3. Looks. Per connection kind there are three independent registrations: a router
  // (the path's shape), a route editor (the grips of a selected wire) and a painter (the
  // line). Colour and width come from the theme, keyed by kind; the dash is a painter option.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of types) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace(
    "data",
    createPortGlyphPainter({ labelFont: "11px system-ui, sans-serif" }),
  );
  painters.connections.replace(
    "default",
    createConnectionPainter({ arrowhead: true }),
  );
  painters.connections.replace(
    "control",
    createConnectionPainter({ arrowhead: true, dash: CONTROL_DASH }),
  );
  painters.connections.replace(
    "bus",
    createConnectionPainter({ arrowhead: true }),
  );
  const routers: Readonly<Record<Routing, ConnectionRouter>> = {
    curved: createBezierRouter(),
    orthogonal: createOrthogonalRouter({ cornerRadius: 6 }),
  };
  const routes = createRouteRegistry();
  const routeEditors = createRouteEditorRegistry();
  for (const kind of KINDS) {
    routes.register(kind, routers.curved);
    // A curved path has no segments, so the editor shows grips only while orthogonal.
    routeEditors.register(kind, createOrthogonalSegmentEditor());
  }
  // `setTheme(..., { replace: true })` starts from the default theme, so the per-kind
  // overrides go into every theme the demo sets.
  const themeFor = (scheme: Scheme): ThemeInput => ({
    ...(scheme === "light" ? LIGHT_EDITOR_THEME : {}),
    typeOverrides: {
      control: { connectionColor: CONTROL_COLOUR },
      bus: { connectionWidth: BUS_WIDTH },
    },
  });

  // 4. The view. Reconnecting is a tool option, off by default; the demo starts with it on.
  let emptyDrop: EmptyDrop = "cancel";
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    routes,
    routeEditors,
    theme: themeFor(currentScheme()),
    initialFit: true,
    input: {
      toolOptions: { reconnect: { onEmptyDrop: emptyDrop } },
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
  });
  const offScheme = watchScheme((scheme) =>
    view.setTheme(themeFor(scheme), { replace: true }),
  );

  // 5. Settings. Each one is a call on the running view; none remounts it.
  const settings = page.section("settings");
  addRadios<Routing>(
    settings,
    "Routing",
    "Replaces the router of every kind in view.routes; all wires are redrawn at once. " +
      "Pinned segments are kept and used again when orthogonal comes back.",
    [
      ["curved", "Curved"],
      ["orthogonal", "Orthogonal"],
    ],
    "curved",
    (routing) => {
      for (const kind of KINDS) view.routes.replace(kind, routers[routing]);
      view.element.focus();
    },
  );
  const reconnectOptions = (on: boolean) =>
    on ? { onEmptyDrop: emptyDrop } : (false as const);
  const reconnectBox = addCheckbox(
    settings,
    "Reconnect",
    "Dragging a wire near one of its ends pulls that end off, to drop it on another port. " +
      "The reconnect tool option, changed with view.setToolOptions.",
    true,
    (on) => {
      view.setToolOptions({ reconnect: reconnectOptions(on) });
      for (const radio of dropRadios) radio.disabled = !on;
      view.element.focus();
    },
  );
  const dropRadios = addRadios<EmptyDrop>(
    settings,
    "On empty drop",
    "What releasing a pulled-off end on empty space does: keep the wire as it was, or " +
      "delete it (one undo step).",
    [
      ["cancel", "Cancel"],
      ["delete", "Delete"],
    ],
    emptyDrop,
    (choice) => {
      emptyDrop = choice;
      view.setToolOptions({
        reconnect: reconnectOptions(reconnectBox.checked),
      });
      view.element.focus();
    },
  );

  // 6. Legend, in the strip under the editor.
  const accent = "var(--g-accent)";
  const legend = page.legend();
  addLegend(legend, "Kinds", [
    [lineSample(accent, 2, undefined, "default"), "new wires"],
    [lineSample(CONTROL_COLOUR, 2, CONTROL_DASH, "control"), "dashed"],
    [lineSample(accent, BUS_WIDTH, undefined, "bus"), "thick"],
  ]);
  addLegend(legend, "Gestures", [
    ["click a wire", "select"],
    ["drag a grip", "move a segment"],
    ["drag a diamond", "add a step"],
    ["double-click a grip", "free it"],
    ["drag near a wire's end", "reconnect"],
    ["`Delete`", "delete"],
    [`\`${mod}+Z\``, "undo"],
    ["`Esc`", "cancel a drag"],
    ["`F`", "fit"],
  ]);

  // 7. State: the selected wire, read from the model, and the last change to a wire, read
  // from the committed patch of each "change" event.
  const state = page.section("state");
  const selected = document.createElement("dl");
  selected.className = "g-stats";
  const last = document.createElement("p");
  last.className = "g-help";
  last.textContent = "No wire changed yet.";
  state.append(selected, last);
  const row = (term: string, value: string) => {
    const dt = document.createElement("dt");
    dt.textContent = term;
    const dd = document.createElement("dd");
    dd.textContent = value;
    selected.append(dt, dd);
  };
  const showSelection = () => {
    selected.replaceChildren();
    const ids = view.selection.connections();
    const record =
      ids.length === 1 && ids[0] && model.reader.getConnection(ids[0]);
    if (!record) {
      row("Selected wire", ids.length > 1 ? `${ids.length} wires` : "none");
      return;
    }
    row("Kind", record.kind);
    row("Wire", wireName(model.reader, record));
    row("Route", routeText(record));
  };
  showSelection();
  const offSelection = view.on("selection", showSelection);
  const offChange = model.on("change", (event) => {
    const text = describeWireChange(event.patch, event.origin, model.reader);
    if (text !== undefined) last.textContent = `Last: ${text}.`;
    showSelection();
  });
  const offRejected = view.on("connection-rejected", ({ rejection }) => {
    last.textContent = `Refused: ${rejection.message}`;
  });

  return () => {
    offRejected();
    offChange();
    offSelection();
    offScheme();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
