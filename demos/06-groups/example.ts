// Demo 6: groups. A group is a titled frame around some nodes. It lives in the model as a
// record (title, lock, pin), each member node names its group, and the frame is computed
// from the members, so every group edit is a patch with an undo step like any other.
import {
  type Command,
  createCardGeometry,
  createGeometryRegistry,
  createGraphModel,
  type Endpoint,
  type GroupId,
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
} from "@paceholder/nodeeditor-js/view";
import {
  followUndoStack,
  renderUndoStack,
} from "../01-first-graph/undo-stack.js";
import { addCheckbox, addLegend } from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  type Scheme,
  watchScheme,
} from "../shared/scheme.js";
import { padlockIcon, pinIcon } from "./icons.js";
import { describeMembership, renderMembership } from "./membership.js";

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Groups",
    dir: "06-groups",
    description:
      "A group's frame follows its members, and dragging the frame moves them all. " +
      `Drop a node on a frame to add it; hold \`${mod}\` while dragging to take it out.`,
    tryThis: [
      "Drag the Intake frame: the group moves as one.",
      "Drop Logger on the Processing frame to add it.",
      `Drag Parser out with \`${mod}\` held: it leaves Intake.`,
      `Select Logger and Monitor, press \`${mod}+G\` and type a title.`,
      "Double-click a group's title to rename it.",
      "Lock Intake with its padlock, then drag Reader.",
      "Pin Processing, then drag its frame: the view pans.",
    ],
  });

  // 1. The model: one node type with an input and an output.
  const model = createGraphModel();
  const port = (direction: "input" | "output", label: string): PortSpec => ({
    direction,
    typeKey: "data",
    label,
  });
  // Card geometry: a 28-unit title bar, then one 24-unit row per port on each side.
  model.registry.register({
    type: "stage",
    label: "Stage",
    defaultSize: { width: 120, height: 64 },
    ports: () => [port("input", "in"), port("output", "out")],
  });

  // 2. Starting content, outside the undo history. `groupNodes` makes a group of the
  // listed nodes; the frame needs no position or size.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (title: string, x: number, y: number): NodeId => {
    const id = seed({
      kind: "createNode",
      type: "stage",
      title,
      position: { x, y },
    }).nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const end = (id: NodeId, label: string): Endpoint => {
    const found = model.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const group = (title: string, nodes: readonly NodeId[]): GroupId => {
    const id = seed({ kind: "groupNodes", nodes, title }).groups[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const reader = node("Reader", 0, 0);
  const parser = node("Parser", 170, 0);
  const filter = node("Filter", 400, 0);
  const mixer = node("Mixer", 570, 0);
  const logger = node("Logger", 170, 170);
  const monitor = node("Monitor", 570, 170);
  seed({ kind: "connect", from: end(reader, "out"), to: end(parser, "in") });
  seed({ kind: "connect", from: end(parser, "out"), to: end(filter, "in") });
  seed({ kind: "connect", from: end(filter, "out"), to: end(mixer, "in") });
  seed({ kind: "connect", from: end(parser, "out"), to: end(logger, "in") });
  seed({ kind: "connect", from: end(mixer, "out"), to: end(monitor, "in") });
  const intake = group("Intake", [reader, parser]);
  const processing = group("Processing", [filter, mixer]);

  // 3. Looks. The frame painter is its own registration (`painters.group`); the default
  // one draws the title, the pin and the padlock. Its colours come from the theme.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  geometry.register("stage", createCardGeometry());
  painters.nodes.register("stage", createCardPainter());
  painters.portGlyphs.replace(
    "data",
    createPortGlyphPainter({ labelFont: "11px system-ui, sans-serif" }),
  );
  const themeFor = (scheme: Scheme) =>
    scheme === "light" ? LIGHT_EDITOR_THEME : {};

  // 4. The view. Group gestures are part of the built-in select-and-move tool, and
  // `Mod+G` and `Mod+Shift+G` are in the default keymap.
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

  // 5. Settings. Joining and leaving by drag is a tool option; the lock and the pin are
  // fields of the group record, set with model commands, so they are undo steps too.
  const settings = page.section("settings");
  addCheckbox(
    settings,
    "Join and leave by drag",
    "Off: only the commands change membership. A tool option.",
    true,
    (on) => {
      view.setToolOptions({ groups: { dragMembership: on } });
      view.element.focus();
    },
  );
  const lockBox = addCheckbox(
    settings,
    "Lock Intake",
    "Same as its padlock: members move only together.",
    false,
    (on) => {
      model.setGroupLocked(intake, on);
      view.element.focus();
    },
  );
  const pinBox = addCheckbox(
    settings,
    "Pin Processing",
    "Same as its pin: the frame stays put.",
    false,
    (on) => {
      model.setGroupPinned(processing, on);
      view.element.focus();
    },
  );
  // The boxes mirror the records: a click on an icon, an undo or an ungroup changes them.
  const syncBoxes = () => {
    const a = model.reader.getGroup(intake);
    const b = model.reader.getGroup(processing);
    lockBox.checked = a?.locked === true;
    lockBox.disabled = a === undefined;
    pinBox.checked = b?.pinned === true;
    pinBox.disabled = b === undefined;
  };

  // 6. Legend, in the strip under the editor.
  const legend = page.legend();
  addLegend(legend, "Frame", [
    [padlockIcon("padlock"), "members move together; nobody joins or leaves"],
    [pinIcon("pin"), "a drag on the frame pans; members stay free"],
    ["doubled border", "the dragged node joins on drop"],
  ]);
  addLegend(legend, "Keys", [
    [`\`${mod}+G\``, "group"],
    [`\`${mod}+Shift+G\``, "ungroup"],
    [`hold \`${mod}\` while dragging`, "leave the group"],
    ["double-click title, `F2`", "rename"],
    ["`Delete` on a frame", "removes the frame only"],
    [`\`${mod}+Z\``, "undo"],
    ["`F`", "fit"],
  ]);

  // 7. State: membership read from the model after every change, the last join or leave
  // read from the change's patch, and the undo stack of demo 1.
  const state = page.section("state");
  const members = document.createElement("dl");
  members.className = "g-stats";
  const last = document.createElement("p");
  last.className = "g-help";
  last.textContent = "Nobody joined or left a group yet.";
  const list = document.createElement("ol");
  list.className = "g-stack";
  state.append(members, last, list);
  const refresh = () => {
    renderMembership(members, model.reader);
    syncBoxes();
  };
  refresh();
  const offChange = model.on("change", (event) => {
    const text = describeMembership(event.patch, model.reader);
    if (text !== undefined) last.textContent = `Last: ${text}.`;
    refresh();
  });
  const offStack = followUndoStack(model, (stack) =>
    renderUndoStack(list, stack),
  );

  return () => {
    offStack();
    offChange();
    offScheme();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
