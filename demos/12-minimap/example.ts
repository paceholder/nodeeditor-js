// Demo 12: a minimap. A second view of the same model, with no input, shows exactly what
// the main view shows, scaled down: same shape, same area, corner to corner (minimap.ts).
import {
  createCardGeometry,
  createGeometryRegistry,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  mountView,
} from "@paceholder/nodeeditor-js/view";
import { addCheckbox } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import { CARD_COLOURS, CARD_TYPES, createMinimapModel } from "./graph.js";
import { AS_MAIN_VIEW, followMainView, PLAIN_RECTANGLES } from "./minimap.js";
import "./minimap.css";

const SMALL_WIDTH = 220;

function registries() {
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const type of CARD_TYPES) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace("data", createPortGlyphPainter());
  return { geometry, painters };
}

const PLACEMENTS = [
  ["bottom-right", "Bottom right"],
  ["bottom-left", "Bottom left"],
  ["top-right", "Top right"],
  ["top-left", "Top left"],
  ["none", "None"],
] as const;

/** A drop-down that puts `target` in a corner of the editor, or hides it. */
function addPlacement(
  parent: HTMLElement,
  title: string,
  target: HTMLElement,
  initial: (typeof PLACEMENTS)[number][0],
  onChange?: () => void,
): void {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const label = document.createElement("label");
  const choose = document.createElement("select");
  for (const [value, text] of PLACEMENTS) choose.add(new Option(text, value));
  choose.value = initial;
  target.dataset.corner = initial;
  choose.addEventListener("change", () => {
    target.dataset.corner = choose.value;
    onChange?.();
  });
  label.append(`${title} `, choose);
  const help = document.createElement("p");
  help.className = "g-help";
  help.textContent =
    "One of the four corners of the editor, or none to hide it.";
  wrap.append(label, help);
  parent.append(wrap);
}

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Minimap",
    dir: "12-minimap",
    description:
      "A second view of the same model sits in the corner and shows exactly what the main " +
      "view shows, only smaller: same shape, every node in the same place from corner to " +
      "corner. It takes no input and draws less.",
    tryThis: [
      "Pan and zoom the main view; the small one follows at once.",
      "Drag a node: the small view moves it when you let go.",
      "Pick another placement for the minimap in the settings.",
      "Resize the window: the small view keeps the main view's shape.",
      "Turn off the plain rectangles and zoom in: the small view keeps its cards.",
    ],
  });

  const model = createMinimapModel();
  const mainHost = document.createElement("div");
  mainHost.className = "m-main";
  const smallHost = document.createElement("div");
  smallHost.className = "m-small";
  page.editor.append(mainHost, smallHost);

  const main = mountView(mainHost, {
    model,
    ...registries(),
    label: "Main view",
    theme: { typeOverrides: CARD_COLOURS },
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
  });
  const small = mountView(smallHost, {
    model,
    ...registries(),
    label: "Minimap",
    input: false,
    theme: { ...PLAIN_RECTANGLES, typeOverrides: CARD_COLOURS },
  });
  const follow = followMainView(main, small, smallHost, SMALL_WIDTH);

  const settings = page.section("settings");
  addCheckbox(
    settings,
    "Plain rectangles in the small view",
    "Raises the small view's own detail thresholds so it never draws titles, ports or " +
      "painters; the main view keeps its own.",
    true,
    (on) => {
      small.setTheme(on ? PLAIN_RECTANGLES : AS_MAIN_VIEW);
      follow.sync();
    },
  );

  // Where each floating piece sits: one of the four corners of the editor, or hidden.
  // Keeping the two apart is the app's business, so the choices are independent.
  addPlacement(settings, "Minimap placement", smallHost, "bottom-right", () =>
    follow.sync(),
  );

  return () => {
    follow.dispose();
    small.dispose();
    main.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
