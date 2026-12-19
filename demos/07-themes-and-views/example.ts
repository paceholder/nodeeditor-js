// Demo 7: design tokens and themes. Two views are mounted on one model, and each takes its
// look from CSS custom properties on its own container (themes.css), so a theme is a class.
// The model owns the graph and the undo history; each view owns its viewport, selection
// and theme.
import {
  createGeometryRegistry,
  createImageSymbolGeometry,
  type GraphModel,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  arrowsAtHeads,
  COMMAND_IDS,
  createCardPainter,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  defaultDecorations,
  mountView,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import { addButton, addButtonRow, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDemoModel, NODE_TYPES, PUMP_TYPE } from "./graph.js";
import { addRadios, type Pane, splitEditor } from "./panel.js";
import pumpUrl from "./pump.svg?url";
import { THEME_NAMES, type ThemeName } from "./themes.js";

const themeClass = (name: ThemeName) => `t-theme-${name}`;

/** Put a theme on a view: swap the class on its container. The view notices the class. */
function applyTheme(pane: Pane, name: ThemeName): void {
  for (const [other] of THEME_NAMES) {
    pane.host.classList.remove(themeClass(other));
  }
  pane.host.classList.add(themeClass(name));
}

/** The node geometries of this demo, one registry for the scene that the views share. */
function createGeometry() {
  const geometry = createGeometryRegistry();
  for (const [type] of NODE_TYPES) {
    geometry.register(type, dataflow.card());
  }
  geometry.register(
    PUMP_TYPE,
    createImageSymbolGeometry({ paintedMargin: 22 }),
  );
  return geometry;
}

/** Mount one view of `model` into `pane`, with its own registries and a theme class. */
function mountOne(
  model: GraphModel,
  pane: Pane,
  label: string,
  theme: ThemeName,
  shareWith?: ViewHandle,
): ViewHandle {
  const painters = createPainterRegistries();
  for (const [type] of NODE_TYPES) {
    painters.nodes.register(type, createCardPainter());
  }
  painters.nodes.register(PUMP_TYPE, createImageSymbolPainter());
  painters.portGlyphs.replace("data", createPortGlyphPainter());
  // The class goes on before the view is mounted, so the first frame has the theme.
  pane.host.classList.add(themeClass(theme));
  return mountView(pane.host, {
    model,
    decorations: { ...defaultDecorations, connection: arrowsAtHeads },
    // The geometry belongs to the scene, so a view that shares the first view's scene takes
    // its registrations from it; each view still has its own painters and theme.
    ...(shareWith
      ? { shareSceneWith: shareWith }
      : { geometry: createGeometry() }),
    painters,
    label,
    // The picture is an SVG with `currentColor`: the theme's icon tint colours it.
    assets: {
      resolve: async () => {
        const res = await fetch(pumpUrl);
        if (!res.ok) throw new Error(`pump picture: HTTP ${res.status}`);
        return { kind: "svg", text: await res.text() } as const;
      },
    },
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
      // Drag a wire near one of its ends to move that end to another port.
      toolOptions: { reconnect: {} },
    },
  });
}

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Design tokens and themes",
    dir: "07-themes-and-views",
    description:
      "A theme is a block of CSS custom properties on a view's container, here one class " +
      "per theme. The view reads them and follows when they change.",
    tryThis: [
      "Pick another theme for each view below; the class on the container is all that changes.",
      "Switch the background to dots or crosses and zoom in or out: the grid keeps its density.",
      `Drag a node in one view and press \`${mod}+Z\` in the other: one model, one history.`,
    ],
  });
  // This demo has its own themes, so the editor area does not take the gallery's shared one.
  page.editor.classList.add("g-own-theme");

  // 1. One model (graph.ts).
  const model = createDemoModel();

  // 2. Two views on it, in two panes of the editor area. The model is the same object,
  // so there is no copy to keep in step.
  const panes = splitEditor(page.editor);
  // The second view shows the first one's scene (node bounds, port positions, wire paths
  // and the spatial index) instead of building its own.
  const left = {
    name: "Left",
    pane: panes[0],
    theme: "light" as ThemeName,
    view: mountOne(model, panes[0], "Left view", "light"),
  };
  const right = {
    name: "Right",
    pane: panes[1],
    theme: "dark" as ThemeName,
    view: mountOne(model, panes[1], "Right view", "dark", left.view),
  };
  const views = [left, right];

  // The caption over each view: its theme and zoom, drawn in the view's own colours.
  const showCaption = (v: (typeof views)[number]) => {
    const theme = v.view.theme();
    const paletteName = THEME_NAMES.find(([key]) => key === v.theme)?.[1];
    const zoom = Math.round(v.view.viewport.get().zoom * 100);
    v.pane.caption.textContent = `${v.name} · ${paletteName} · ${zoom}%`;
    v.pane.caption.style.color = theme.textColor;
    v.pane.caption.style.background = theme.nodeFill;
    v.pane.caption.style.borderColor = theme.nodeStroke;
  };

  // 3. Settings: a theme per view, and the grid pattern.
  const settings = page.section("settings");
  for (const v of views) {
    addRadios(
      settings,
      `${v.name} view theme`,
      `Changes the class on the ${v.name.toLowerCase()} view's container.`,
      THEME_NAMES,
      v.theme,
      (name) => {
        v.theme = name;
        applyTheme(v.pane, name);
        showCaption(v);
        // A focused radio button keeps the keys; hand them back to this view.
        v.view.element.focus();
      },
    );
  }
  addRadios(
    settings,
    "Background",
    "Sets `--nodeeditor-grid-pattern` on the page; both views follow.",
    [
      ["lines", "Lines"],
      ["dots", "Dots"],
      ["crosses", "Crosses"],
      ["none", "None"],
    ],
    "lines",
    (pattern) => root.style.setProperty("--nodeeditor-grid-pattern", pattern),
  );

  // 4. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Shared", [
    ["nodes and wires", ""],
    ["geometry scene (bounds, paths, index)", ""],
    ["undo history", ""],
  ]);
  addLegend(legend, "Per view", [
    ["viewport", ""],
    ["selection", ""],
    ["theme (its container's CSS)", ""],
  ]);
  addLegend(legend, "Keys", [
    ["drag empty space", "pan"],
    ["wheel", "zoom the view under the pointer"],
    ["`F`", "fit the focused view"],
    [`\`${mod}+Z\``, "undo in either view"],
  ]);

  // 5. State: each view's zoom and selection, read from its events, and the shared
  // history, read from the model's.
  const state = page.section("state");
  const buttons = addButtonRow(state);
  const undo = addButton(buttons, "Undo", () => model.undo());
  const redo = addButton(buttons, "Redo", () => model.redo());
  const table = document.createElement("dl");
  table.className = "g-stats";
  state.append(table);
  const render = () => {
    table.replaceChildren();
    const row = (term: string, value: string) => {
      const dt = document.createElement("dt");
      dt.textContent = term;
      const dd = document.createElement("dd");
      dd.textContent = value;
      table.append(dt, dd);
    };
    for (const v of views) {
      row(
        `${v.name} view zoom`,
        `${Math.round(v.view.viewport.get().zoom * 100)}%`,
      );
      row(`${v.name} view selection`, `${v.view.selection.size} selected`);
    }
    const history = model.historyState();
    undo.disabled = !history.canUndo;
    redo.disabled = !history.canRedo;
    row(
      "Shared next undo",
      history.canUndo ? (history.undoLabel ?? "Edit") : "none",
    );
  };
  const offs = [
    model.on("history", render),
    ...views.flatMap((v) => [
      v.view.on("viewport", () => {
        showCaption(v);
        render();
      }),
      v.view.on("selection", render),
      v.view.on("theme", () => showCaption(v)),
    ]),
  ];
  for (const v of views) showCaption(v);
  render();

  return () => {
    for (const off of offs) off();
    for (const v of views) v.view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
