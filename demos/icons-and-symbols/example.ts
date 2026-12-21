// Icons and symbols. An image-symbol node is a picture with ports placed on it.
// The library never fetches a picture itself: a node names it by a reference and the
// app's resolver says what the reference means. A monochrome SVG drawn in `currentColor`
// takes the `iconTint` theme token; a raster picture is drawn as it is. Rotating and
// mirroring turn the picture, its ports and the wire ends together.
import {
  type Command,
  createGeometryRegistry,
  createGraphModel,
  createImageSymbolGeometry,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  COMMAND_IDS,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  mountView,
  type ThemeInput,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import {
  resolveNodeStyle,
  resolveTheme,
} from "@paceholder/nodeeditor-js/view/advanced";
import {
  addButton,
  addButtonRow,
  addLegend,
  swatch,
} from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import gaugeUrl from "./pictures/gauge.png?url";
import pumpUrl from "./pictures/pump.svg?url";
import tankUrl from "./pictures/tank.svg?url";
import valveUrl from "./pictures/valve.svg?url";

type Flow = dataflow.DataflowSignature["flow"];

// The only code that fetches. A reference the app does not know is a failed asset.
const PICTURES: Readonly<Record<string, string>> = {
  "valve-symbol": valveUrl,
  "pump-symbol": pumpUrl,
  "tank-symbol": tankUrl,
  "gauge-picture": gaugeUrl,
};
const isRaster = (ref: string) => ref === "gauge-picture";

async function resolvePicture(ref: string) {
  const url = PICTURES[ref];
  if (!url) throw new Error(`unknown picture ${ref}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`picture ${ref}: HTTP ${res.status}`);
  return isRaster(ref)
    ? ({ kind: "blob", blob: await res.blob() } as const)
    : ({ kind: "svg", text: await res.text() } as const);
}

const TINTS = [
  ["Blue", "#4a90d9"],
  ["Green", "#4caf72"],
  ["Red", "#d9534f"],
  ["Violet", "#9b6bd3"],
] as const;
const AMBER = "#e0a030";
const TEAL = "#3fb6b0";

// A port's `placement` is a fraction of the unrotated picture: (0, 0.5) is the middle of
// its left edge. The fractions match where each SVG draws its pipe stubs.
const flow = (kind: Flow, x: number, y: number): PortSpec =>
  (kind === "input" ? dataflow.inputPort : dataflow.outputPort)("flow", {
    placement: { x, y },
  });
const SYMBOLS = [
  [
    "valve",
    "Valve",
    80,
    48,
    [flow("input", 0, 0.625), flow("output", 1, 0.625)],
  ],
  ["pump", "Pump", 80, 80, [flow("input", 0, 0.55), flow("output", 1, 0.225)]],
  ["tank", "Tank", 70, 110, [flow("input", 0, 0.22), flow("output", 1, 0.82)]],
  ["gauge", "Gauge", 64, 64, [flow("input", 0, 0.5)]],
] as const;

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Icons and symbols",
    dir: "icons-and-symbols",
    description:
      "A symbol node is a picture with ports on it. SVG symbols take the theme's icon " +
      "tint unless a node has its own; a PNG keeps its colours. Rotating or mirroring " +
      "turns the picture, its ports and the wires together.",
    tryThis: [
      "Select a symbol and press `R` to rotate it, `M` to mirror it.",
      "Pick another icon tint below: the amber and teal valves and the PNG gauge keep theirs.",
      "Watch the state below for the selected symbol.",
    ],
  });

  // 1. The model. Each symbol type says its size and where its ports sit on the picture.
  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
  });
  for (const [type, label, width, height, ports] of SYMBOLS) {
    model.registry.register({
      type,
      label,
      defaultSize: { width, height },
      ports: () => ports,
    });
  }

  // 2. Starting content, applied with `history: "skip"` so it is not an undo step. The
  // picture is named in the payload field `asset`, which the painter reads by default.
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
    asset: string,
    title: string,
    x: number,
    y: number,
  ): NodeId => {
    const id = seed({
      kind: "createNode",
      type,
      title,
      position: { x, y },
      payload: { asset },
    }).nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const link = (from: NodeId, to: NodeId) => {
    const [out] = dataflow.outputsOf(model.reader, from);
    const [into] = dataflow.inputsOf(model.reader, to);
    if (!out || !into) throw new Error("no ports to link");
    seed({
      kind: "connect",
      ends: [
        { node: from, port: out.id },
        { node: to, port: into.id },
      ],
    });
  };
  const feed = node("tank", "tank-symbol", "Feed tank", 0, 20);
  const pump = node("pump", "pump-symbol", "Pump", 150, 50);
  const valve = node("valve", "valve-symbol", "Valve (theme tint)", 320, -40);
  const amber = node(
    "valve",
    "valve-symbol",
    "Valve (own tint: amber)",
    320,
    70,
  );
  const teal = node(
    "valve",
    "valve-symbol",
    "Valve (own tint: teal)",
    320,
    180,
  );
  const product = node("tank", "tank-symbol", "Product tank", 490, 20);
  const gauge = node(
    "gauge",
    "gauge-picture",
    "Gauge (PNG, not tinted)",
    650,
    60,
  );
  link(feed, pump);
  link(pump, valve);
  link(pump, amber);
  link(pump, teal);
  link(valve, product);
  link(product, gauge);
  // The group's frame fits around the titles, also those wider than their valve.
  seed({ kind: "groupNodes", nodes: [valve, amber, teal], title: "Valves" });

  // 3. Looks. One geometry and one painter preset serve every symbol type. The title is
  // drawn upright below the picture, in a band as wide as the title.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of SYMBOLS) {
    geometry.register(type, createImageSymbolGeometry());
    painters.nodes.register(type, createImageSymbolPainter());
  }
  painters.portGlyphs.replace("flow", createPortGlyphPainter());

  // The tint is a theme token; the page's CSS gives the default one. Two valves carry their
  // own through `nodeOverrides`, which win over the theme's value.
  const theme: ThemeInput = {
    nodeOverrides: {
      [amber]: { iconTint: AMBER },
      [teal]: { iconTint: TEAL },
    },
  };

  // 4. The view, with the app's resolver. R, Shift+R, M and Shift+M are in the default
  // keymap.
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    assets: { resolve: resolvePicture },
    theme,
    initialFit: true,
    // Drag a wire near one of its ends to move that end to another port.
    interaction: { reconnect: {} },
  });
  // The tint the theme has when no code value is set: from the page's CSS.
  const defaultTint = () => view.theme().iconTint ?? view.theme().textColor;
  const defaultMarks: HTMLElement[] = [];
  const defaultSwatch = (text: string) => {
    const item = swatch("square", defaultTint(), text);
    defaultMarks.push(item.firstElementChild as HTMLElement);
    return item;
  };
  const offTheme = view.on("theme", () => {
    for (const mark of defaultMarks) mark.style.background = defaultTint();
    renderState();
  });

  // 5. Settings: the theme's icon tint, and the rotate and mirror commands the keys run.
  const settings = page.section("settings");
  const tintSetting = document.createElement("div");
  tintSetting.className = "g-setting";
  const tintLabel = document.createElement("span");
  tintLabel.textContent = "Theme icon tint";
  const radios = document.createElement("div");
  radios.className = "g-radios g-wrap";
  const choices: readonly (readonly [string, string | undefined])[] = [
    ["Theme default", undefined],
    ...TINTS,
  ];
  for (const [label, value] of choices) {
    const line = document.createElement("label");
    const radio = document.createElement("input");
    radio.type = "radio";
    radio.name = "icon-tint";
    radio.checked = value === undefined;
    radio.addEventListener("change", () => {
      // `undefined` removes the code value, so the page's CSS tint applies again.
      view.setTheme({ iconTint: value });
    });
    line.append(
      radio,
      " ",
      value === undefined
        ? defaultSwatch(label)
        : swatch("square", value, label),
    );
    radios.append(line);
  }
  const tintHelp = document.createElement("p");
  tintHelp.className = "g-help";
  tintHelp.textContent =
    "Every icon without its own tint. The iconTint theme token.";
  tintSetting.append(tintLabel, radios, tintHelp);
  settings.append(tintSetting);

  const status = document.createElement("p");
  status.className = "g-help";
  // The buttons run the same commands as the keys; a command says why it is unavailable.
  const run = (id: string, args: unknown) => {
    const outcome = view.commands.run(id, args);
    status.textContent = outcome.ok ? "" : outcome.rejection.message;
    view.element.focus();
  };
  const transform = document.createElement("div");
  transform.className = "g-setting";
  const transformLabel = document.createElement("span");
  transformLabel.textContent = "Selected symbols";
  transform.append(transformLabel);
  const rotateRow = addButtonRow(transform);
  addButton(rotateRow, "Rotate left", () =>
    run(COMMAND_IDS.rotate, { turns: -1 }),
  );
  addButton(rotateRow, "Rotate right", () =>
    run(COMMAND_IDS.rotate, { turns: 1 }),
  );
  const mirrorRow = addButtonRow(transform);
  addButton(mirrorRow, "Mirror ↔", () =>
    run(COMMAND_IDS.mirror, { axis: "horizontal" }),
  );
  addButton(mirrorRow, "Mirror ↕", () =>
    run(COMMAND_IDS.mirror, { axis: "vertical" }),
  );
  const transformHelp = document.createElement("p");
  transformHelp.className = "g-help";
  transformHelp.textContent =
    "The same as the keys; each press is one undo step.";
  transform.append(transformHelp, status);
  settings.append(transform);
  addSaveButton(settings, view);

  // 6. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Pictures", [
    [defaultSwatch("SVG"), "drawn in the theme tint"],
    [
      swatch("square", "#e0a030", "own"),
      "own tint: set on one node, wins over the theme",
    ],
    [swatch("square", "#4caf50", "PNG"), "drawn as it is"],
  ]);
  addLegend(legend, "Keys", [
    ["`R` `Shift+R`", "rotate right, left"],
    ["`M`", "mirror left to right"],
    ["`Shift+M`", "mirror top to bottom"],
    ["drag empty space", "pan"],
    ["wheel", "zoom"],
  ]);

  // 7. State: the selected symbol, read from the model when the selection or the model
  // changes. The model keeps quarter turns and one mirror flag; a top-to-bottom mirror is
  // stored as a left-to-right mirror plus a half turn.
  const state = page.section("state");
  const table = document.createElement("dl");
  table.className = "g-stats";
  const empty = document.createElement("p");
  empty.className = "g-empty";
  empty.textContent = "Select a symbol.";
  state.append(table, empty);
  const renderState = () => {
    const selected = view.selection.nodes();
    const id = selected.length === 1 ? selected[0] : undefined;
    const record = id === undefined ? undefined : model.reader.getNode(id);
    empty.hidden = record !== undefined;
    empty.textContent =
      selected.length > 1
        ? `${selected.length} symbols selected; select one to see its state.`
        : "Select a symbol.";
    if (!record) {
      table.replaceChildren();
      return;
    }
    const payload = record.payload;
    const asset =
      typeof payload === "object" && payload !== null && "asset" in payload
        ? String(payload.asset)
        : "";
    // The style the painter gets: theme, then node type override, then node override.
    const resolved = resolveNodeStyle(view.theme(), record).iconTint;
    const tintText = isRaster(asset)
      ? "none (raster)"
      : resolved === resolveTheme(view.theme()).iconTint
        ? `${resolved} (theme)`
        : `${resolved} (own)`;
    const rows: readonly (readonly [string, string])[] = [
      ["Symbol", record.title ?? record.type],
      ["Picture", isRaster(asset) ? "PNG" : "SVG"],
      ["Rotation", `${record.rotation * 90}° clockwise`],
      ["Mirrored", record.mirrored ? "yes" : "no"],
      ["Tint", tintText],
    ];
    table.replaceChildren(
      ...rows.flatMap(([term, value]) => {
        const dt = document.createElement("dt");
        dt.textContent = term;
        const dd = document.createElement("dd");
        dd.textContent = value;
        return [dt, dd];
      }),
    );
  };
  const offSelection = view.on("selection", () => {
    status.textContent = "";
    renderState();
  });
  const offChange = model.on("change", renderState);
  renderState();

  return () => {
    offChange();
    offSelection();
    offTheme();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}

/**
 * Saves the whole graph as a PNG: at full detail whatever the zoom, without the selection,
 * once every picture has loaded.
 */
function addSaveButton(settings: HTMLElement, view: ViewHandle): void {
  const setting = document.createElement("div");
  setting.className = "g-setting";
  const label = document.createElement("span");
  label.textContent = "Image";
  const help = document.createElement("p");
  help.className = "g-help";
  help.textContent = "The whole graph, sharp at any zoom.";
  setting.append(label);
  addButton(addButtonRow(setting), "Save as PNG", async () => {
    const result = await view.exportImage();
    if (!result.ok) {
      help.textContent = result.rejection.message;
      return;
    }
    const url = URL.createObjectURL(result.value.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "symbols.png";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  setting.append(help);
  settings.append(setting);
}
