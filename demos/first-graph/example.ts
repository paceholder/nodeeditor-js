// A first graph. A model holds nodes, ports and connections; a view draws it and
// handles the mouse and keyboard. Every gesture is a command on the model, so it lands in
// the undo history, which the panel shows as a list.
import {
  type Command,
  createGeometryRegistry,
  createGraphModel,
  type Endpoint,
  type NodeId,
  type PortSpec,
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
import { installContextMenu } from "./context-menu.js";
import { followUndoStack, renderUndoStack } from "./undo-stack.js";

type Flow = dataflow.DataflowSignature["flow"];

const CONTROL_COLOUR = "#e0a030";
const GRID_STEP = 20;

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "First graph",
    dir: "first-graph",
    description:
      "A model holds the nodes and wires; a view draws them and handles mouse and " +
      "keyboard. Every edit is one step in the undo history.",
    tryThis: [
      "Drag empty space to pan; turn the wheel to zoom.",
      "Wire Source B's square level port to the Filter's cutoff. A round port is refused.",
      "Drag a node. `Shift` + click adds to the selection.",
      "`Shift` + drag a box to the right: it selects what is fully inside. To the left: what it touches.",
      `Copy with \`${mod}+C\` and paste at the pointer with \`${mod}+V\`.`,
      "Drag a wire near its end and drop that end on another port.",
      "Right-click a node or empty space for the context menu.",
      `Watch the undo stack below, then press \`${mod}+Z\`.`,
    ],
  });

  // 1. The model. A node type says which ports a new node gets; the type of a port and the
  // rule of the policy decide what it may connect to (here equal types, output to input).
  const model = createGraphModel({
    connectionPolicy: dataflow.policy(),
    connectionDirection: dataflow.direction,
  });
  const data = (flow: Flow, label: string): PortSpec =>
    (flow === "input" ? dataflow.inputPort : dataflow.outputPort)("data", {
      label,
    });
  const control = (flow: Flow, label: string): PortSpec =>
    (flow === "input" ? dataflow.inputPort : dataflow.outputPort)("control", {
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
  seed({ kind: "connect", ends: [port(sourceA, "out"), port(filter, "in")] });
  seed({ kind: "connect", ends: [port(filter, "out"), port(mixer, "a")] });
  seed({ kind: "connect", ends: [port(sourceB, "out"), port(mixer, "b")] });
  seed({ kind: "connect", ends: [port(mixer, "out"), port(output, "in")] });

  // 3. Looks. Geometry (the shape, where ports sit) and painters (how it is drawn) are
  // separate registrations. Port glyphs are chosen by the port's type.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of types) {
    geometry.register(type, dataflow.card());
    painters.nodes.register(type, createCardPainter());
  }
  const glyph = createPortGlyphPainter();
  painters.portGlyphs.replace("data", glyph);
  painters.portGlyphs.replace("control", glyph);
  // Control ports are square and amber.
  const theme: ThemeInput = {
    portTypeOverrides: {
      control: { portShape: "square", portFill: CONTROL_COLOUR },
    },
  };

  // 4. The view. Pan, zoom, selection, moving, connecting, the clipboard and the default
  // keymap are built in; F for "fit all" is added here.
  const view = mountView(page.editor, {
    model,
    decorations: { ...defaultDecorations, connection: arrowsAtHeads },
    geometry,
    painters,
    theme,
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
    },
    // Drag a wire near one of its ends to move that end to another port.
    interaction: { reconnect: {} },
  });
  const removeMenu = installContextMenu(view);

  // 5. Settings: grid snapping is an interaction option that can change at run time.
  addCheckbox(
    page.section("settings"),
    "Snap to grid",
    `Nodes land on a ${GRID_STEP}-unit grid. \`Alt\` skips it for one drag.`,
    false,
    (on) => {
      view.setInteractionOptions({ gridStep: on ? GRID_STEP : undefined });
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
    removeMenu();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
