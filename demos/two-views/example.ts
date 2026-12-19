// Two views of one model. The model owns the graph and the undo history; each view
// owns its viewport, selection and look. The second view shares the first one's scene.
import {
  createGeometryRegistry,
  type GraphModel,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";
import {
  arrowsAtHeads,
  COMMAND_IDS,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  defaultDecorations,
  mountView,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import { addButton, addButtonRow, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDemoModel, NODE_TYPES } from "./graph.js";
import { type Pane, splitEditor } from "./panes.js";

/** Mount one view of `model` into `pane`, with its own painters. */
function mountOne(
  model: GraphModel,
  pane: Pane,
  label: string,
  shareWith?: ViewHandle,
): ViewHandle {
  const painters = createPainterRegistries();
  for (const [type] of NODE_TYPES) {
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace("data", createPortGlyphPainter());
  const geometry = (): ReturnType<typeof createGeometryRegistry> => {
    const registry = createGeometryRegistry();
    for (const [type] of NODE_TYPES) registry.register(type, dataflow.card());
    return registry;
  };
  return mountView(pane.host, {
    model,
    decorations: { ...defaultDecorations, connection: arrowsAtHeads },
    // The geometry belongs to the scene: a view that shares the first view's scene
    // (node bounds, port positions, wire paths, the spatial index) takes it from there.
    ...(shareWith ? { shareSceneWith: shareWith } : { geometry: geometry() }),
    painters,
    label,
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
  });
}

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Two views of one model",
    dir: "two-views",
    description:
      "Two views show one model. Each has its own viewport and selection; the graph and " +
      "its undo history are shared, so an edit in one shows in the other at once.",
    tryThis: [
      "Drag a node in one view: the other follows.",
      `Press \`${mod}+Z\` in the other view: one model, one history.`,
      "Select or zoom in one view: the other keeps its own.",
    ],
  });

  // 1. One model (graph.ts), and two views on it in two panes. The model is the same
  // object, so there is no copy to keep in step.
  const model = createDemoModel();
  const panes = splitEditor(page.editor);
  const left = mountOne(model, panes[0], "Left view");
  const right = mountOne(model, panes[1], "Right view", left);
  const views = [
    { name: "Left", pane: panes[0], view: left },
    { name: "Right", pane: panes[1], view: right },
  ];

  // The caption over each view: its zoom, drawn in the view's own colours.
  const showCaption = (v: (typeof views)[number]) => {
    const theme = v.view.theme();
    const zoom = Math.round(v.view.viewport.get().zoom * 100);
    v.pane.caption.textContent = `${v.name} · ${zoom}%`;
    v.pane.caption.style.color = theme.textColor;
    v.pane.caption.style.background = theme.nodeFill;
    v.pane.caption.style.borderColor = theme.nodeStroke;
  };

  // 2. Legend, in the strip under the editor.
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

  // 3. State: each view's zoom and selection, read from its events, and the shared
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
