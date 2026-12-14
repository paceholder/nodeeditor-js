// Demo 7: design tokens and themes. Two views are mounted on one model, and each takes its
// look from CSS custom properties on its own container (themes.css), so a theme is a class.
// The model owns the graph and the undo history; each view owns its viewport, selection
// and theme.
import {
  createCardGeometry,
  createGeometryRegistry,
  createImageSymbolGeometry,
  type GraphModel,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createImageSymbolPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  mountView,
  type ViewHandle,
} from "@paceholder/nodeeditor-js/view";
import { addButton, addButtonRow, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDemoModel, NODE_TYPES, PUMP_TYPE } from "./graph.js";
import { addColor, addRadios, type Pane, splitEditor } from "./panel.js";
import pumpUrl from "./pump.svg?url";
import { BLUEPRINT, THEME_NAMES, type ThemeName } from "./themes.js";

const themeClass = (name: ThemeName) => `t-theme-${name}`;

/** Put a theme on a view: a class for the CSS themes, `setTheme` for the object. */
function applyTheme(pane: Pane, view: ViewHandle, name: ThemeName): void {
  for (const [other] of THEME_NAMES) {
    pane.host.classList.remove(themeClass(other));
  }
  if (name === "code") {
    // The look as data, with no class: the CSS layer has nothing to say.
    view.setTheme(BLUEPRINT, { replace: true });
  } else {
    // Drop the code layer, then let the class do the work. The view notices the class.
    view.setTheme({}, { replace: true });
    pane.host.classList.add(themeClass(name));
  }
}

/** Mount one view of `model` into `pane`, with its own registries and a theme class. */
function mountOne(
  model: GraphModel,
  pane: Pane,
  label: string,
  theme: ThemeName,
): ViewHandle {
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of NODE_TYPES) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  geometry.register(
    PUMP_TYPE,
    createImageSymbolGeometry({ paintedMargin: 22 }),
  );
  painters.nodes.register(PUMP_TYPE, createImageSymbolPainter());
  painters.portGlyphs.replace("data", createPortGlyphPainter());
  // The class goes on before the view is mounted, so the first frame has the theme.
  pane.host.classList.add(themeClass(theme));
  return mountView(pane.host, {
    model,
    geometry,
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
      "A theme is a block of CSS custom properties on a view's container: set them in a " +
      "class, with `light-dark()`, or from your own design system. The view reads them, " +
      "follows the page when they change, and the code can still override any of them.",
    tryThis: [
      "Pick another theme for each view below; the class on the container is all that changes.",
      'Choose "The page\'s design system" and move the accent colour: the editor follows.',
      'Choose "Follows the system" and change your system\'s light or dark setting.',
      'Compare "Blueprint" with "Blueprint as a theme object": the same pixels.',
      `Drag a node in one view and press \`${mod}+Z\` in the other: one model, one history.`,
    ],
  });
  // This demo has its own themes, so the editor area does not take the gallery's shared one.
  page.editor.classList.add("g-own-theme");
  // The page's own design tokens (themes.css) are defined on the page's root.
  root.classList.add("t-app");

  // 1. One model (graph.ts).
  const model = createDemoModel();

  // 2. Two views on it, in two panes of the editor area. The model is the same object,
  // so there is no copy to keep in step.
  const panes = splitEditor(page.editor);
  const views = [
    { name: "Left", pane: panes[0], theme: "light" as ThemeName },
    { name: "Right", pane: panes[1], theme: "app" as ThemeName },
  ].map((v) => ({
    ...v,
    view: mountOne(model, v.pane, `${v.name} view`, v.theme),
  }));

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

  // 3. Settings: a theme per view, and the page's accent colour.
  const settings = page.section("settings");
  for (const v of views) {
    addRadios(
      settings,
      `${v.name} view theme`,
      `Changes the class on the ${v.name.toLowerCase()} view's container, or calls \`setTheme\` for the object.`,
      THEME_NAMES,
      v.theme,
      (name) => {
        v.theme = name;
        applyTheme(v.pane, v.view, name);
        showCaption(v);
        // A focused radio button keeps the keys; hand them back to this view.
        v.view.element.focus();
      },
    );
  }
  addColor(
    settings,
    "The page's accent colour",
    "Sets `--app-accent` on the page. Views that point their tokens at it follow without any call.",
    "#4fc3a1",
    (value) => root.style.setProperty("--app-accent", value),
  );

  // 4. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Shared", [
    ["nodes and wires", ""],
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
