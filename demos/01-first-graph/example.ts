// Demo 1: a first graph. A model holds nodes, ports and connections; a view draws it and
// handles the mouse and keyboard. Every gesture is a command on the model, so it lands in
// the undo history, which the panel shows as a list.
import {
  type Command,
  createCardGeometry,
  createGeometryRegistry,
  createGraphModel,
  type Endpoint,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  mountView,
  type ThemeInput,
} from "@paceholder/nodeeditor-js/view";
import {
  addButton,
  addButtonRow,
  addCheckbox,
  addLegend,
  swatch,
} from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";
import { installContextMenu } from "./context-menu.js";
import { followUndoStack, renderUndoStack } from "./undo-stack.js";

const CONTROL_COLOUR = "#e0a030";
const GRID_STEP = 20;

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "First graph",
    dir: "01-first-graph",
    description:
      "Four node types with typed ports, mounted in a view with the built-in tools: pan, " +
      "zoom, select, move, connect, copy and paste, the keyboard shortcuts and a context " +
      "menu. Every edit is one step in the undo history.",
    tryThis: [
      "Drag empty space to pan; turn the wheel to zoom.",
      "Drag from the square level port of Source B to the square cutoff port of the Filter. " +
        "Try a round port instead: the types differ, so it is refused.",
      "Click a node and drag it; `Shift` + click adds to the selection, `Shift` + drag on " +
        "empty space draws a selection box.",
      `Copy with \`${mod}+C\` and paste at the pointer with \`${mod}+V\`.`,
      "Drag a wire close to one of its ends: that end comes off; drop it on another port.",
      "Right-click a node or empty space for the context menu.",
      `Watch the undo stack below while you edit, then press \`${mod}+Z\`.`,
    ],
  });

  // 1. The model. A node type says which ports a new node gets; the type key of a port
  // decides what it may connect to (the default policy wants equal keys).
  const model = createGraphModel();
  const data = (direction: "input" | "output", label: string): PortSpec => ({
    direction,
    typeKey: "data",
    label,
  });
  const control = (direction: "input" | "output", label: string): PortSpec => ({
    direction,
    typeKey: "control",
    label,
  });
  // Card geometry: a 28-unit title bar, then one 24-unit row per port on each side.
  const types = [
    [
      "source",
      "Source",
      88,
      [data("output", "out"), control("output", "level")],
    ],
    [
      "filter",
      "Filter",
      88,
      [data("input", "in"), control("input", "cutoff"), data("output", "out")],
    ],
    [
      "mixer",
      "Mixer",
      88,
      [data("input", "a"), data("input", "b"), data("output", "out")],
    ],
    ["output", "Output", 64, [data("input", "in")]],
  ] as const;
  for (const [type, label, height, ports] of types) {
    model.registry.register({
      type,
      label,
      defaultSize: { width: 140, height },
      ports: () => ports,
    });
  }

  // 2. Starting content, applied with `history: "skip"` so it is not an undo step.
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
  const port = (id: NodeId, label: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const sourceA = node("source", "Source A", 0, 0);
  const sourceB = node("source", "Source B", 0, 160);
  const filter = node("filter", "Filter", 220, 0);
  const mixer = node("mixer", "Mixer", 440, 60);
  const output = node("output", "Output", 660, 72);
  seed({ kind: "connect", from: port(sourceA, "out"), to: port(filter, "in") });
  seed({ kind: "connect", from: port(filter, "out"), to: port(mixer, "a") });
  seed({ kind: "connect", from: port(sourceB, "out"), to: port(mixer, "b") });
  seed({ kind: "connect", from: port(mixer, "out"), to: port(output, "in") });

  // 3. Looks. Geometry (the shape, where ports sit) and painters (how it is drawn) are
  // separate registrations. Port glyphs are chosen by the port's type key.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of types) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  const glyph = createPortGlyphPainter({
    labelFont: "11px system-ui, sans-serif",
  });
  painters.portGlyphs.replace("data", glyph);
  painters.portGlyphs.replace("control", glyph);
  // Control ports are square and amber. `setTheme(..., { replace: true })` starts from the
  // default theme, so this override goes into every theme the demo sets.
  const themeFor = (scheme: Scheme): ThemeInput => ({
    ...(scheme === "light" ? LIGHT_EDITOR_THEME : {}),
    typeOverrides: {
      control: { portShape: "square", portFill: CONTROL_COLOUR },
    },
  });

  // 4. The view. Pan, zoom, selection, moving, connecting, the clipboard and the default
  // keymap are built in; F for "fit all" is added here.
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    theme: themeFor(currentScheme()),
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
      // Drag a wire near one of its ends to move that end to another port.
      toolOptions: { reconnect: {} },
    },
  });
  const offScheme = watchScheme((scheme) =>
    view.setTheme(themeFor(scheme), { replace: true }),
  );
  const removeMenu = installContextMenu(view);

  // 5. Settings: grid snapping is a tool option that can change at run time.
  addCheckbox(
    page.section("settings"),
    "Snap to grid",
    `Moved nodes land on a ${GRID_STEP}-unit grid. Hold \`Alt\` to skip it for one drag.`,
    false,
    (on) => {
      view.setToolOptions({ gridStep: on ? GRID_STEP : undefined });
      view.element.focus();
    },
  );

  // 6. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Ports", [
    [swatch("round", "#d8dde6", "data"), ""],
    [swatch("square", CONTROL_COLOUR, "control"), "only equal types connect"],
  ]);
  addLegend(legend, "Keys", [
    ["drag empty space", "pan"],
    ["wheel", "zoom"],
    ["`Shift` + drag", "box select"],
    ["drag near a wire's end", "move that end"],
    ["`Delete`", "delete"],
    [`\`${mod}+Z\` \`${mod}+Shift+Z\``, "undo, redo"],
    [`\`${mod}+A\``, "select all"],
    [`\`${mod}+C\` \`X\` \`V\``, "copy, cut, paste"],
    [`\`${mod}+D\``, "duplicate"],
    ["arrows", "nudge"],
    ["`F`", "fit"],
    ["`Esc`", "deselect"],
    ["right-click", "menu"],
  ]);

  // 7. State: the undo stack, rebuilt from the model's events (see undo-stack.ts).
  const state = page.section("state");
  const buttons = addButtonRow(state);
  const undo = addButton(buttons, "Undo", () => model.undo());
  const redo = addButton(buttons, "Redo", () => model.redo());
  const list = document.createElement("ol");
  list.className = "g-stack";
  const note = document.createElement("p");
  note.className = "g-help";
  note.textContent =
    "The model reports only the next undo and redo label; this list is rebuilt from its change and history events, with names read from each change.";
  state.append(list, note);
  const offStack = followUndoStack(model, (stack) => {
    undo.disabled = !stack.canUndo;
    redo.disabled = !stack.canRedo;
    renderUndoStack(list, stack);
  });

  return () => {
    offStack();
    offScheme();
    removeMenu();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
