// Demo 8: what the host controls. The host owns the document here (a fake host in the
// page, fake-host.ts): the editor shows every edit at once and hands it over. New nodes
// are the host's business: it decides what a "create" request makes and names it. The page
// also locks the view, makes nodes read-only, and saves and loads the document as JSON.
import {
  type CapabilityAction,
  createCardGeometry,
  createCounterIdGenerator,
  createGeometryRegistry,
  createNodeTypeRegistry,
  createSnapshotModel,
  err,
  loadDocument,
  ok,
  type Point,
  saveDocument,
} from "@paceholder/nodeeditor-js";
import {
  COMMAND_IDS,
  createCardPainter,
  createConnectionPainter,
  createPainterRegistries,
  createPortGlyphPainter,
  DEFAULT_KEYMAP,
  mountView,
} from "@paceholder/nodeeditor-js/view";
import {
  addButton,
  addButtonRow,
  addCheckbox,
  addLegend,
} from "../shared/controls.js";
import { createDemoPage } from "../shared/page.js";
import {
  currentScheme,
  LIGHT_EDITOR_THEME,
  watchScheme,
} from "../shared/scheme.js";
import { ADD_STEP, installContextMenu } from "./context-menu.js";
import { createFakeHost, type HostSettings } from "./fake-host.js";
import {
  addPart,
  addRadios,
  addSlider,
  createHostLog,
  createJsonView,
} from "./panel-parts.js";
import { placeholderPainter } from "./placeholders.js";
import { startingDocument } from "./starting-document.js";

// Every per-node action; "Read-only nodes" denies them all.
const NODE_ACTIONS: readonly CapabilityAction[] = [
  "move",
  "resize",
  "rotate",
  "mirror",
  "edit",
  "connect",
  "disconnect",
  "delete",
];

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Host and saving",
    dir: "08-host-and-saving",
    description:
      "The host is the application around the editor. Often it is a remote server that " +
      "owns the document, and the editor only works for it. Here the page emulates such a " +
      "server: it answers after a delay and accepts or refuses as you set it. The editor " +
      "shows each edit at once and sends it to the server. New nodes are the server's " +
      "business: the editor asks, the server decides and names them (h1, h2, ...). The " +
      "host can also lock the editor, make nodes read-only, and save and load the graph " +
      "as JSON.",
    tryThis: [
      'Right-click empty space and pick "Add a step here": a dashed box waits while the server decides.',
      `Select a step and press \`${mod}+D\`: the server gets a duplicate request with node IDs.`,
      "Set the server's answer to Refuse and add a step again: the dashed box goes away.",
      "Lock the editor: you can still pan, zoom and select, but not edit.",
      "Turn on read-only nodes: nothing moves or connects, yet new steps can still be added.",
      "Save, change the graph, then Load: the saved JSON comes back.",
    ],
  });

  // 1. The fake host, and the model that talks to it. With `nodeCreation: "delegated"` a
  // create, paste or duplicate becomes an intent for `onDelegate`; the editor names only
  // connections, with its own ID generator (the host names its entities h1, h2, ...).
  // The host's settings, changed by the panel and read by the host on every request.
  const settings = { answer: "accept" as HostSettings["answer"], delayMs: 800 };
  let readOnlyNodes = false;
  const state = page.section("state");
  const docPart = addPart(state, "Document");
  const logLine = createHostLog(addPart(state, "What the server received"));
  // A placeholder comes and goes without a model change, so the page repaints the
  // view's interaction layer itself whenever the host takes up or answers a request.
  let repaint = () => {};
  const log = (text: string, answer: string) => {
    logLine(text, answer);
    repaint();
  };
  const registry = createNodeTypeRegistry();
  registry.register({
    type: "step",
    label: "Step",
    defaultSize: { width: 140, height: 64 },
    ports: () => [
      { direction: "input", typeKey: "flow", label: "in" },
      { direction: "output", typeKey: "flow", label: "out" },
    ],
  });
  const host = createFakeHost(registry, () => settings, log);
  const model = createSnapshotModel({
    registry,
    idGenerator: createCounterIdGenerator(),
    onSubmit: host.onSubmit,
    nodeCreation: "delegated",
    onDelegate: host.onDelegate,
    // The host's own say on each node and action, asked on every edit. Returning
    // `undefined` leaves the decision to the type and the library defaults.
    capabilityPolicy: {
      decide: (action) =>
        readOnlyNodes && NODE_ACTIONS.includes(action) ? false : undefined,
    },
  });
  host.connect(model);
  // The host's document arrives as a push, as it would from a server.
  model.pushSnapshot(startingDocument());

  // 2. The view, with a painter for the placeholders of creations the host is deciding.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  geometry.register("step", createCardGeometry());
  painters.nodes.register("step", createCardPainter());
  painters.portGlyphs.replace(
    "flow",
    createPortGlyphPainter({ labelFont: "11px system-ui, sans-serif" }),
  );
  painters.connections.replace(
    "default",
    createConnectionPainter({ arrowhead: true }),
  );
  const themeFor = () =>
    currentScheme() === "light" ? LIGHT_EDITOR_THEME : {};
  const view = mountView(page.editor, {
    model,
    geometry,
    painters,
    theme: themeFor(),
    initialFit: true,
    input: {
      keymap: [...DEFAULT_KEYMAP, { chord: "F", command: COMMAND_IDS.fitAll }],
      // Drag a wire near one of its ends to move that end to another port.
      toolOptions: { reconnect: {} },
    },
  });
  const offScheme = watchScheme(() =>
    view.setTheme(themeFor(), { replace: true }),
  );
  const removePlaceholders = view.interaction.add(placeholderPainter(registry));
  repaint = () => view.interaction.invalidate();

  // 3. "Add a step here": the demo's own command, so the lock refuses it like any edit.
  const removeCommand = view.commands.register<{ readonly at: Point<"world"> }>(
    {
      id: ADD_STEP,
      labelKey: "demo.addStep",
      availability: ({ at }) =>
        model.can({ kind: "createNode", type: "step", position: at }),
      run: ({ at }) => {
        const result = model.createNode("step", at);
        return result.status === "rejected"
          ? err(result.rejection)
          : ok({ changed: false });
      },
    },
  );
  const removeMenu = installContextMenu(view);

  // 4. Settings.
  const settingsBody = page.section("settings");
  const lockBox = addCheckbox(
    settingsBody,
    "Lock the editor",
    "`view.setLocked`: a view setting. Pan, zoom and select still work; edits are refused.",
    false,
    (on) => view.setLocked(on),
  );
  const offLock = view.on("lock", ({ locked }) => {
    lockBox.checked = locked;
  });
  addCheckbox(
    settingsBody,
    "Read-only nodes",
    "The host's capability policy denies every node action: move, connect, delete. " +
      "The model refuses, so code and other views are refused too.",
    false,
    (on) => {
      readOnlyNodes = on;
    },
  );
  addRadios(
    settingsBody,
    "The server's answer to new nodes",
    "Other edits are always accepted.",
    [
      ["accept", "Accept"],
      ["refuse", "Refuse"],
    ],
    settings.answer,
    (answer) => {
      settings.answer = answer;
    },
  );
  addSlider(
    settingsBody,
    "Server delay",
    "How long the emulated server takes to answer a new node, like a network round trip.",
    { min: 0, max: 3000, step: 100 },
    settings.delayMs,
    (ms) => `${ms} ms`,
    (ms) => {
      settings.delayMs = ms;
    },
  );

  // 5. State: save and load the document; the host's log is under it.
  let saved: string | undefined;
  const buttons = addButtonRow(docPart);
  const json = createJsonView(docPart);
  json.show(undefined, "Nothing saved yet.");
  addButton(buttons, "Save", () => {
    const result = saveDocument(model, { indent: 2 });
    if (!result.ok)
      return json.show(saved, result.rejection[0]?.message ?? "Not saved");
    saved = result.value;
    json.show(saved, `Saved ${saved.length} characters.`);
  });
  addButton(buttons, "Load", () => {
    if (saved === undefined) return json.show(undefined, "Save first.");
    // Loading replaces the whole document and clears the undo history.
    const result = loadDocument(model, saved);
    json.show(
      saved,
      result.ok
        ? "Loaded the saved document; the undo history is cleared."
        : `Not loaded: ${result.rejection[0]?.message ?? "unknown problem"}`,
    );
  });

  // 6. Legend.
  const legend = page.legend();
  const mark = document.createElement("span");
  mark.className = "h-placeholder";
  const waiting = document.createElement("span");
  waiting.append(mark, "dashed box");
  addLegend(legend, undefined, [
    [waiting, "a new node the host has not made yet"],
    ["right-click", "add a step"],
    [`\`${mod}+D\``, "duplicate"],
    [`\`${mod}+C\` \`${mod}+V\``, "copy, paste"],
    [`\`${mod}+Z\``, "undo"],
  ]);

  return () => {
    offLock();
    offScheme();
    removeMenu();
    removeCommand();
    removePlaceholders();
    host.dispose();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
