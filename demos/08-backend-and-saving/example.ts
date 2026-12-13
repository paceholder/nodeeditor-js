// Demo 8: what the backend controls. The backend owns the document here (a fake backend in the
// page, fake-backend.ts): the editor shows every edit at once and hands it over. New nodes
// are the backend's business: it decides what a "create" request makes and names it. The page
// also locks the view, makes nodes read-only, and saves and loads the document as JSON.
import {
  type CapabilityAction,
  createCardGeometry,
  createCounterIdGenerator,
  createGeometryRegistry,
  createNodeTypeRegistry,
  createSyncedModel,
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
import { type BackendSettings, createFakeBackend } from "./fake-backend.js";
import {
  addPart,
  addRadios,
  addSlider,
  createBackendLog,
  createJsonView,
} from "./panel-parts.js";
import { placeholderPainter } from "./placeholders.js";
import { isFixed, startingDocument } from "./starting-document.js";

// Every per-node action; "Server protects fixed steps" denies them all on a fixed step.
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
    title: "Backend and saving",
    dir: "08-backend-and-saving",
    description:
      "The backend owns the document, often on a server; this page emulates one. The " +
      "editor shows each edit at once and sends it to the server. New nodes are made " +
      "by the server: the editor asks, the server names them.",
    tryThis: [
      'Right-click and pick "Add a step here": a dashed box waits for the server.',
      `Select a step and press \`${mod}+D\`.`,
      "Set the answer to Refuse and add a step: the box goes away.",
      "Turn on View only: nothing changes, but you can still pan and select.",
      "Turn on Server protects fixed steps: Collect and Publish stay put.",
      "Save, change the graph, then Load.",
    ],
  });

  // 1. The fake backend, and the model that talks to it. With `nodeCreation: "delegated"` a
  // create, paste or duplicate becomes an intent for `onDelegate`; the editor names only
  // connections, with its own ID generator (the backend names its entities h1, h2, ...).
  // The backend's settings, changed by the panel and read by the backend on every request.
  const settings = {
    answer: "accept" as BackendSettings["answer"],
    delayMs: 800,
  };
  let readOnlyFixed = false;
  const state = page.section("state");
  const docPart = addPart(state, "Document");
  const logLine = createBackendLog(addPart(state, "What the server received"));
  // A placeholder comes and goes without a model change, so the page repaints the
  // view's interaction layer itself whenever the backend takes up or answers a request.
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
  const backend = createFakeBackend(registry, () => settings, log);
  const model = createSyncedModel({
    registry,
    idGenerator: createCounterIdGenerator(),
    onSubmit: backend.onSubmit,
    nodeCreation: "delegated",
    onDelegate: backend.onDelegate,
    // The backend's own say on each node and action, asked on every edit. Returning
    // `undefined` leaves the decision to the type and the library defaults.
    capabilityPolicy: {
      decide: (action, node) =>
        readOnlyFixed && isFixed(node) && NODE_ACTIONS.includes(action)
          ? false
          : undefined,
    },
  });
  backend.connect(model);
  // The backend's document arrives as a sync, as it would from a server.
  model.syncGraph(startingDocument());

  // 2. The view, with a painter for the placeholders of creations the backend is deciding.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  geometry.register("step", createCardGeometry());
  // A fixed step says so at the right end of its title bar.
  painters.nodes.register(
    "step",
    createCardPainter({
      secondaryOf: (n) => (isFixed(n) ? "fixed" : undefined),
    }),
  );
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
  const stopHeading = document.createElement("div");
  stopHeading.className = "g-setting";
  stopHeading.textContent = "Who can stop an edit";
  settingsBody.append(stopHeading);
  const lockBox = addCheckbox(
    settingsBody,
    "View only (your switch)",
    "Your switch, this editor only. `view.setLocked`.",
    false,
    (on) => view.setLocked(on),
  );
  const offLock = view.on("lock", ({ locked }) => {
    lockBox.checked = locked;
  });
  addCheckbox(
    settingsBody,
    "Server protects fixed steps",
    "The server's rule, in every window. A capability policy.",
    false,
    (on) => {
      readOnlyFixed = on;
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
    "How long the server takes to answer a new node.",
    { min: 0, max: 3000, step: 100 },
    settings.delayMs,
    (ms) => `${ms} ms`,
    (ms) => {
      settings.delayMs = ms;
    },
  );

  // 5. State: save and load the document; the backend's log is under it.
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
    [waiting, "a new node the backend has not made yet"],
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
    backend.dispose();
    view.dispose();
    model.dispose();
    root.replaceChildren();
  };
}
