// Design tokens and themes. The view takes its look from CSS custom properties on its
// container (themes.css), so a theme is a class. The view reads them and follows when they
// change; the state panel shows what it read.
import {
  createGeometryRegistry,
  createImageSymbolGeometry,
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
  type ThemeTokens,
} from "@paceholder/nodeeditor-js/view";
import { addLegend, swatch } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { createDemoModel, NODE_TYPES, PUMP_TYPE } from "./graph.js";
import pumpUrl from "./pump.svg?url";
import { addRadios } from "./radios.js";
import { THEME_NAMES, type ThemeName } from "./themes.js";

const themeClass = (name: ThemeName) => `t-theme-${name}`;

/** The tokens the state panel shows: what the view read from CSS, finished. */
const SHOWN: readonly (readonly [keyof ThemeTokens, string])[] = [
  ["backgroundColor", "Background"],
  ["nodeFill", "Node fill"],
  ["nodeStroke", "Node border"],
  ["textColor", "Text"],
  ["connectionColor", "Wire"],
  ["selectionColor", "Selection"],
];

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Design tokens and themes",
    dir: "themes",
    description:
      "A theme is a block of CSS custom properties on the view's container, here one class " +
      "per theme. The view reads them and follows when they change.",
    tryThis: [
      "Pick a theme below: the class on the container is all that changes.",
      "With Follow the page, switch Light and Dark in the header: the view follows the page.",
      "Switch the background to dots or crosses and zoom: the grid keeps its density.",
    ],
  });

  // 1. One model (graph.ts) and the view's registries.
  const model = createDemoModel();
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of NODE_TYPES) {
    geometry.register(type, dataflow.card());
    painters.nodes.register(type, createCardPainter());
  }
  geometry.register(
    PUMP_TYPE,
    createImageSymbolGeometry({ paintedMargin: 22 }),
  );
  painters.nodes.register(PUMP_TYPE, createImageSymbolPainter());
  painters.portGlyphs.replace("data", createPortGlyphPainter());

  // 2. The view. Its theme comes from the CSS around it; no theme in code.
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    decorations: { ...defaultDecorations, connection: arrowsAtHeads },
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
    },
  });

  // 3. Settings: the theme class and the grid pattern.
  const settings = page.section("settings");
  let current: ThemeName = "page";
  addRadios(
    settings,
    "Theme",
    "Changes the class on the view's container.",
    THEME_NAMES,
    current,
    (name) => {
      // A theme of this demo replaces the gallery's own one (`g-own-theme`).
      page.editor.classList.remove(themeClass(current));
      page.editor.classList.toggle("g-own-theme", name !== "page");
      if (name !== "page") page.editor.classList.add(themeClass(name));
      current = name;
      // A focused radio button keeps the keys; hand them back to the view.
      view.element.focus();
    },
  );
  addRadios(
    settings,
    "Background",
    "Sets `--nodeeditor-grid-pattern` on the page.",
    [
      ["lines", "Lines"],
      ["dots", "Dots"],
      ["crosses", "Crosses"],
      ["none", "None"],
    ],
    "lines",
    (pattern) => root.style.setProperty("--nodeeditor-grid-pattern", pattern),
  );

  // 4. State: the tokens the view read, updated on its "theme" event.
  const state = page.section("state");
  const table = document.createElement("dl");
  table.className = "g-stats";
  state.append(table);
  const render = () => {
    const theme = view.theme();
    table.replaceChildren();
    for (const [key, label] of SHOWN) {
      const value = String(theme[key]);
      const dt = document.createElement("dt");
      dt.append(swatch("square", value, label));
      const dd = document.createElement("dd");
      dd.textContent = value;
      table.append(dt, dd);
    }
  };
  const off = view.on("theme", render);
  render();

  // 5. Legend, in the strip under the editor.
  addLegend(page.legend(), "Keys", [
    ["drag empty space", "pan"],
    ["wheel", "zoom"],
    ["`F`", "fit all"],
  ]);

  return () => {
    off();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
