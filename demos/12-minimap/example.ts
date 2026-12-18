// Demo 12: the minimap and the controls panel, both built into the view. The minimap is a
// view option: it shows the main view's area, scaled down, from the view's own scene.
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
  mountViewControls,
} from "@paceholder/nodeeditor-js/view";
import { flowSideOf } from "../shared/dataflow-ports.js";
import { createDemoPage } from "../shared/page.js";
import { CARD_COLOURS, CARD_TYPES, createMinimapModel } from "./graph.js";

const PLACEMENTS = [
  ["bottom-right", "Bottom right"],
  ["bottom-left", "Bottom left"],
  ["top-right", "Top right"],
  ["top-left", "Top left"],
  ["none", "None"],
] as const;
type Placement = (typeof PLACEMENTS)[number][0];

/** A drop-down that puts a floating piece of the view in a corner, or hides it. */
function addPlacement(
  parent: HTMLElement,
  title: string,
  help: string,
  initial: Placement,
  onChange: (value: Placement) => void,
): void {
  const wrap = document.createElement("div");
  wrap.className = "g-setting";
  const label = document.createElement("label");
  const choose = document.createElement("select");
  for (const [value, text] of PLACEMENTS) choose.add(new Option(text, value));
  choose.value = initial;
  choose.addEventListener("change", () => onChange(choose.value as Placement));
  label.append(`${title} `, choose);
  const note = document.createElement("p");
  note.className = "g-help";
  note.textContent = help;
  wrap.append(label, note);
  parent.append(wrap);
}

export function mount(root: HTMLElement): () => void {
  const page = createDemoPage(root, {
    title: "Minimap and controls",
    dir: "12-minimap",
    description:
      "The view can show a small picture of what it shows, corner to corner, and a panel " +
      "to zoom, fit and lock. Both are options of the view; neither builds data of its own.",
    tryThis: [
      "Pan and zoom the main view; the minimap follows at once.",
      "Press + and -: the zoom eases, and quick presses add up.",
      "Press the fit button: the view zooms and pans to show every node.",
      "Press the lock: nodes no longer move, but you can still pan and zoom.",
      "Pick other corners in the settings; keeping them apart is up to the app.",
    ],
  });

  const model = createMinimapModel();
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const type of CARD_TYPES) {
    geometry.register(type, createCardGeometry({ sideOf: flowSideOf }));
    painters.nodes.register(type, createCardPainter());
  }
  painters.portGlyphs.replace("data", createPortGlyphPainter());

  const host = document.createElement("div");
  host.style.cssText = "position:absolute;inset:0;";
  page.editor.append(host);
  const view = mountView(host, {
    model,
    geometry,
    painters,
    theme: { typeOverrides: CARD_COLOURS },
    initialFit: true,
    minimap: { placement: "bottom-right" },
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
  });
  const controls = mountViewControls(view, { corner: "bottom-left" });

  const settings = page.section("settings");
  addPlacement(
    settings,
    "Minimap placement",
    "One of the four corners of the editor, or none to hide it.",
    "bottom-right",
    (value) => view.minimap.setPlacement(value),
  );
  addPlacement(
    settings,
    "Controls placement",
    "The same choice for the zoom, fit and lock panel.",
    "bottom-left",
    (value) => controls.setOptions({ corner: value }),
  );

  return () => {
    controls.dispose();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
