// Demo 7: themes and two views. Two views are mounted on one model. The model owns the
// graph and the undo history, so both views show every edit at once and either can undo
// it; each view owns its viewport, selection and theme.
import {
  createCardGeometry,
  createGeometryRegistry,
  type GraphModel,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  mountView,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import { addButton, addButtonRow, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDemoModel, NODE_TYPES } from "./graph.js";
import { PALETTE_NAMES, PALETTES, type PaletteName } from "./palettes.js";
import { addRadios, type Pane, splitEditor } from "./panel.js";

/** Mount one view of `model` into `pane`, with its own registries and theme. */
function mountOne(
  model: GraphModel,
  pane: Pane,
  label: string,
  palette: PaletteName,
): ViewHandle {
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of NODE_TYPES) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace("data", createPortGlyphPainter());
  return mountView(pane.host, {
    model,
    geometry,
    painters,
    label,
    theme: PALETTES[palette],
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
    title: "Themes and two views",
    dir: "07-themes-and-views",
    description:
      "Two views mounted on one model. The model holds the nodes, the wires and the undo " +
      "history, so an edit in one view shows in the other at once. Each view has its own " +
      "viewport, selection and theme. A theme is plain data: colours and widths.",
    tryThis: [
      "Drag a node in the left view and watch it move in the right one.",
      "Select a node in the left view, then another in the right: each keeps its own selection.",
      "Turn the wheel over one view: only that view zooms.",
      `Press \`${mod}+Z\` in either view: there is one undo history.`,
      "Pick another theme for each view below.",
    ],
  });

  // 1. One model (graph.ts).
  const model = createDemoModel();

  // 2. Two views on it, in two panes of the editor area. The model is the same object,
  // so there is no copy to keep in step.
  const panes = splitEditor(page.editor);
  const views = [
    { name: "Left", pane: panes[0], palette: "light" as PaletteName },
    { name: "Right", pane: panes[1], palette: "dark" as PaletteName },
  ].map((v) => ({
    ...v,
    view: mountOne(model, v.pane, `${v.name} view`, v.palette),
  }));

  // The caption over each view: its theme and zoom, drawn in the view's own colours.
  const showCaption = (v: (typeof views)[number]) => {
    const theme = v.view.theme();
    const paletteName = PALETTE_NAMES.find(([key]) => key === v.palette)?.[1];
    const zoom = Math.round(v.view.viewport.get().zoom * 100);
    v.pane.caption.textContent = `${v.name} · ${paletteName} · ${zoom}%`;
    v.pane.caption.style.color = theme.textColor;
    v.pane.caption.style.background = theme.nodeFill;
    v.pane.caption.style.borderColor = theme.nodeStroke;
  };

  // 3. Settings: a theme per view. `replace` starts from the default theme, so nothing of
  // the previous palette is left behind; the other view is not touched.
  const settings = page.section("settings");
  for (const v of views) {
    addRadios(
      settings,
      `${v.name} view theme`,
      `One \`setTheme\` call on the ${v.name.toLowerCase()} view only.`,
      PALETTE_NAMES,
      v.palette,
      (name) => {
        v.palette = name;
        v.view.setTheme(PALETTES[name], { replace: true });
        showCaption(v);
        // A focused radio button keeps the keys; hand them back to this view.
        v.view.element.focus();
      },
    );
  }

  // 4. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Shared", [
    ["nodes and wires", ""],
    ["undo history", ""],
  ]);
  addLegend(legend, "Per view", [
    ["viewport", ""],
    ["selection", ""],
    ["theme", ""],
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
