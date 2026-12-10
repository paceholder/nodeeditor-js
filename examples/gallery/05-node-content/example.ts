// Demo 5: two ways to put content in a node. A custom painter draws on the canvas inside
// the body (the Lamp's bulb, the Tank's water); a plain HTML control in the view's overlay
// sits on a node and follows it (the Switch's button, the Level's number field). The
// controls edit the node's payload; the page reads the wires and the painters show it.
import {
  createCardGeometry,
  createGeometryRegistry,
} from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import { detailLevel } from "@paceholder/nodeeditor-js/view/advanced";
import { addCheckbox, addLegend, swatch } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";
import "./content.css";
import {
  createDemoModel,
  LAMP,
  LEVEL,
  lampLit,
  SWITCH,
  TANK,
  tankLevel,
} from "./model.js";
import { attachNodeControls } from "./node-controls.js";
import { createLampPainter, createTankPainter } from "./painters.js";

const LEVEL_COLOUR = "#3d8bd9";

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Node content",
    dir: "05-node-content",
    description:
      "Two ways to put content in a node. A custom node painter draws on the canvas: the " +
      "Lamp's bulb and the Tank's water. It is fast for thousands of nodes and stays crisp " +
      "at any zoom, but it cannot take input. A plain HTML element in the view's overlay, " +
      "anchored to a node, is a real control: the Switch's button and the Level's number " +
      "field. The view moves it with the node; use it for inputs, and keep it to a few " +
      "nodes. Each edit changes the node's payload, one undo step. The library has no " +
      "data flow: it stores nodes, ports and wires, and this page reads the wires to light " +
      "a lamp or fill a tank, as a host would.",
    tryThis: [
      "Click Off on Switch 2: Lamp 2 lights up.",
      "Type 85 in the Level's field and press `Enter`: the Tank fills to 85 %.",
      "Drag a Switch by its title or its body around the button: the button moves with it. Pan and zoom too.",
      "Wire Switch 2 into Lamp 1 as well: either switch now lights it.",
      `Press \`${mod}+Z\`: the last edit steps back, the control and the painting with it.`,
      "Zoom out below full detail: the bulb, the water and the HTML controls go together; the nodes stay as plain cards.",
      "Tick Outline the HTML parts: a dashed line marks every HTML element; the rest is canvas.",
    ],
  });

  // 1. The model: node types with typed ports and seeded content (model.ts).
  const model = createDemoModel();

  // 2. Looks. Switch and Level use the card painter; Lamp and Tank get custom painters,
  // registered for their type like any other. The painters ask the page what to show.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const type of [SWITCH, LAMP, LEVEL, TANK])
    geometry.register(type, createCardGeometry());
  painters.nodes.register(SWITCH, createCardPainter());
  painters.nodes.register(LEVEL, createCardPainter());
  painters.nodes.register(
    LAMP,
    createLampPainter((node) => lampLit(model, node.id)),
  );
  painters.nodes.register(
    TANK,
    createTankPainter((node) => tankLevel(model, node.id)),
  );
  const glyph = createPortGlyphPainter({
    labelFont: "11px system-ui, sans-serif",
  });
  painters.portGlyphs.replace("signal", glyph);
  painters.portGlyphs.replace("level", glyph);
  const themeFor = (scheme: Scheme): ThemeInput => ({
    ...(scheme === "light" ? LIGHT_EDITOR_THEME : {}),
    typeOverrides: {
      level: { portShape: "square", portFill: LEVEL_COLOUR },
    },
  });

  // 3. The view. Every committed change repaints the scene, so a painter that reads the
  // wires shows a new lamp state at once.
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    theme: themeFor(currentScheme()),
    initialFit: true,
    // Drag a wire near one of its ends to move that end to another port.
    input: { toolOptions: { reconnect: {} } },
  });
  const offScheme = watchScheme((scheme) =>
    view.setTheme(themeFor(scheme), { replace: true }),
  );

  // 4. The HTML controls (node-controls.ts). Overlays are DOM, outside the level of detail
  // the painters follow, so the page hides them at the same zoom as the painters drop their
  // content: below full detail. Painted and HTML content go together.
  let show = true;
  const fullDetail = () =>
    detailLevel(view.viewport.get().zoom, view.theme()) === "full";
  const options = () => ({ visible: show && fullDetail() });
  const controls = attachNodeControls(model, view, options());
  const offViewport = view.on("viewport", () => controls.update(options()));

  // 5. Settings.
  const settings = page.section("settings");
  addCheckbox(
    settings,
    "Show the HTML controls",
    "Without them the switches and the level cannot be changed: a canvas painter draws, it takes no input.",
    show,
    (on) => {
      show = on;
      controls.update(options());
    },
  );
  addCheckbox(
    settings,
    "Outline the HTML parts",
    "A dashed line around every HTML element in the editor. Everything else is drawn on the canvas.",
    false,
    (on) => page.editor.classList.toggle("g-outline-html", on),
  );

  // 6. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Canvas painter", [
    ["Lamp", "bulb lit by a switch"],
    ["Tank", "water at the level"],
  ]);
  addLegend(legend, "HTML overlay", [
    ["Switch", "button"],
    ["Level", "number field"],
  ]);
  addLegend(legend, "Ports", [
    [swatch("round", "#d8dde6", "signal"), ""],
    [swatch("square", LEVEL_COLOUR, "level"), "only equal types connect"],
  ]);

  // 7. State: the selected node's payload, and what the page computes from the wires.
  const state = page.section("state");
  const heading = document.createElement("p");
  const payload = document.createElement("pre");
  payload.className = "g-payload";
  const computed = document.createElement("p");
  computed.className = "g-help";
  state.append(heading, payload, computed);
  const showState = () => {
    const [only, ...more] = view.selection.nodes();
    const node =
      only !== undefined && more.length === 0
        ? model.reader.getNode(only)
        : undefined;
    payload.hidden = node === undefined;
    if (!node) {
      heading.textContent = "Select one node to see its payload.";
      computed.textContent = "";
      return;
    }
    heading.textContent = `${node.title ?? node.type}: payload`;
    payload.textContent = JSON.stringify(node.payload ?? null, null, 2);
    if (node.type === LAMP)
      computed.textContent = `The page computes from the wires: ${lampLit(model, node.id) ? "lit, a wired switch is on" : "dark, no wired switch is on"}.`;
    else if (node.type === TANK) {
      const level = tankLevel(model, node.id);
      computed.textContent = `The page computes from the wires: ${level === undefined ? "no Level is wired in" : `filled to ${level} %`}.`;
    } else
      computed.textContent =
        "Set by the HTML control in the node, through model.updateNode.";
  };
  showState();
  const offSelection = view.on("selection", showState);
  const offChange = model.on("change", showState);

  return () => {
    offSelection();
    offChange();
    offViewport();
    controls.dispose();
    offScheme();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
