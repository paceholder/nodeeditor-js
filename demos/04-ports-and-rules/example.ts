// Demo 4: ports and rules. A port has a direction (input, output or undirected), a type key
// and a limit; the connection policy decides what may connect and says why not; a
// validator can ask a backend and answer later; and a node's ports can change at run time.
import {
  type Command,
  createCardGeometry,
  createGeometryRegistry,
  createGraphModel,
  type Endpoint,
  type GraphModel,
  type NodeId,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import {
  createCardPainter,
  createConnectionPainter,
  createPainterRegistries,
  createPortGlyphPainter,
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
import { choicePicker } from "./choice-picker.js";
import {
  changeEntries,
  entryCount,
  entrySpec,
  heightFor,
  MAX_ENTRIES,
  MIN_ENTRIES,
} from "./logger-entries.js";
import { addSlider, badge, createLog, rulesTable } from "./panel.js";
import {
  type BackendService,
  createBackendValidator,
  createRulesPolicy,
} from "./rules.js";

const NUMBER_COLOUR = "#d8dde6";
const EVENT_COLOUR = "#e0a030";
const BUS_COLOUR = "#5fb8a0";
const START_DELAY_MS = 800;

export function mount(root: HTMLElement): () => void {
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "Cmd" : "Ctrl";
  const page = createDemoPage(root, {
    title: "Ports and rules",
    dir: "04-ports-and-rules",
    description:
      "A port has a direction, a type and a limit. Rules decide what may connect and " +
      "say why not; a backend can also answer later.",
    tryThis: [
      "Drag Sensor B's alarm to Controller B's value: a cross and the reason.",
      "Drag Sensor B's value to Controller B's value and pick a kind.",
      "Drag Controller B's command to the Display: it is full, so a ring.",
      "Join the two bus ports, from either end.",
      "Tick “Refuse links into the Logger”, then wire into the Logger.",
      `Add an entry to the Logger, connect it, then press \`${mod}+Z\`.`,
    ],
  });

  // 1. The backend's service and the model. The validator reaches the graph through a closure
  // over `model`, which is assigned after `createGraphModel` returns.
  const service: BackendService = { delayMs: 0, refuseLogger: false };
  let model: GraphModel | undefined;
  model = createGraphModel({
    connectionPolicy: createRulesPolicy(),
    connectionValidator: createBackendValidator(() => model?.reader, service),
    // Without a timeout a service that never answers keeps the target pending.
    timeoutMs: 5000,
  });
  const graph = model;

  // 2. Node types. Inputs take one connection unless their spec says otherwise; outputs
  // and undirected ports take any number.
  const port = (
    direction: PortSpec["direction"],
    typeKey: string,
    label: string,
  ): PortSpec => ({ direction, typeKey, label });
  const types = [
    [
      "sensor",
      "Sensor",
      2,
      [port("output", "number", "value"), port("output", "event", "alarm")],
    ],
    [
      "controller",
      "Controller",
      3,
      [
        port("input", "number", "value"),
        port("input", "event", "alarm"),
        port("undirected", "bus", "bus"),
        port("output", "number", "command"),
      ],
    ],
    [
      "display",
      "Display",
      1,
      [{ ...port("input", "number", "value"), limit: 1 }],
    ],
    ["logger", "Logger", 2, [entrySpec(1), entrySpec(2)]],
  ] as const;
  for (const [type, label, rows, ports] of types) {
    graph.registry.register({
      type,
      label,
      defaultSize: { width: 150, height: heightFor(rows) },
      ports: () => ports,
      // The Logger grows with its ports, and a size change needs the resize capability.
      ...(type === "logger" ? { capabilities: { resize: true } } : {}),
    });
  }

  // 3. Starting content, applied with `history: "skip"`. Each connection needs the backend's
  // verdict first: plan, obtain the missing verdicts, plan again, submit.
  let disposed = false;
  const seed = (command: Command) => {
    const planned = graph.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    return graph.submit(planned.patch, { history: "skip" });
  };
  const node = (type: string, title: string, x: number, y: number): NodeId => {
    const result = seed({
      kind: "createNode",
      type,
      title,
      position: { x, y },
    });
    const id =
      result.status === "accepted" ? result.changed.nodes[0] : undefined;
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const end = (id: NodeId, label: string): Endpoint => {
    const found = graph.reader.portsOf(id).find((p) => p.label === label);
    if (!found) throw new Error(`no port ${label}`);
    return { node: id, port: found.id };
  };
  const sensorA = node("sensor", "Sensor A", 0, 0);
  node("sensor", "Sensor B", 0, 240);
  const controllerA = node("controller", "Controller A", 260, -40);
  node("controller", "Controller B", 260, 300);
  const display = node("display", "Display", 520, -20);
  const logger = node("logger", "Logger", 520, 150);
  const links: Command[] = [
    {
      kind: "connect",
      from: end(sensorA, "value"),
      to: end(controllerA, "value"),
      connectionKind: "live",
    },
    {
      kind: "connect",
      from: end(controllerA, "command"),
      to: end(display, "value"),
    },
    {
      kind: "connect",
      from: end(sensorA, "alarm"),
      to: end(logger, "entry 1"),
    },
  ];
  const seedLinks = async () => {
    for (const link of links) {
      const planned = graph.plan(link);
      if (planned.kind === "pending")
        await graph.verifyConnections(planned.missing);
      if (disposed) return;
      seed(link);
    }
    service.delayMs = START_DELAY_MS;
    service.onVerdict = (text) => log.add("verdict", text);
  };

  // 4. Looks. Port glyphs and theme overrides are chosen by the port's type key; the two
  // kinds a sensor-to-controller link can have get their own connection painters.
  const geometry = createGeometryRegistry();
  const painters = createPainterRegistries();
  for (const [type] of types) {
    geometry.register(type, createCardGeometry());
    painters.nodes.register(type, createCardPainter());
  }
  const glyph = createPortGlyphPainter({
    labelFont: "11px system-ui, sans-serif",
  });
  for (const key of ["number", "event", "bus"]) {
    painters.portGlyphs.replace(key, glyph);
  }
  painters.connections.replace("live", createConnectionPainter());
  painters.connections.replace(
    "averaged",
    createConnectionPainter({ dash: [5, 4] }),
  );
  const themeFor = (scheme: Scheme): ThemeInput => ({
    ...(scheme === "light" ? LIGHT_EDITOR_THEME : {}),
    typeOverrides: {
      event: { portShape: "square", portFill: EVENT_COLOUR },
      bus: { portFill: BUS_COLOUR },
    },
  });

  // 5. The view, with the app's own picker for the policy's choice of kind.
  const view = mountView(page.editor, {
    model: graph,
    geometry,
    painters,
    theme: themeFor(currentScheme()),
    initialFit: true,
    // Drag a wire near one of its ends to move that end to another port.
    input: { toolOptions: { reconnect: {} } },
  });
  view.setConnectionChooser(choicePicker(view));
  const offScheme = watchScheme((scheme) =>
    view.setTheme(themeFor(scheme), { replace: true }),
  );

  // 6. Settings.
  const settings = page.section("settings");
  addSlider(
    settings,
    "Validator delay",
    "How long the backend takes to answer; an hourglass shows meanwhile.",
    { min: 0, max: 2000, step: 100 },
    START_DELAY_MS,
    (ms) => `${ms} ms`,
    (ms) => {
      service.delayMs = ms;
    },
  );
  addCheckbox(
    settings,
    "Refuse links into the Logger",
    "The backend's rule, checked after the library's own.",
    false,
    (on) => {
      service.refuseLogger = on;
      // A change to the Logger makes the cached verdicts for its ports stale.
      const planned = graph.plan({
        kind: "updateNode",
        node: logger,
        payload: on ? { subtitle: "refusing" } : null,
      });
      if (planned.kind === "ready")
        graph.submit(planned.patch, { history: "skip" });
      view.element.focus();
    },
  );
  const row = addButtonRow(settings);
  const add = addButton(row, "Add entry", () => {
    changeEntries(graph, logger, 1);
    view.element.focus();
  });
  const remove = addButton(row, "Remove last entry", () => {
    changeEntries(graph, logger, -1);
    view.element.focus();
  });
  const help = document.createElement("p");
  help.className = "g-help";
  help.textContent =
    "Ports change at run time; a removed port takes its wires.";
  settings.append(help);
  const updateButtons = () => {
    const count = entryCount(graph, logger);
    add.disabled = count >= MAX_ENTRIES;
    remove.disabled = count <= MIN_ENTRIES;
  };
  const offPorts = graph.on("change", updateButtons);
  updateButtons();

  // 7. Legend.
  const legend = page.legend();
  addLegend(legend, "Ports", [
    [swatch("round", NUMBER_COLOUR, "number"), ""],
    [swatch("square", EVENT_COLOUR, "event"), ""],
    [swatch("round", BUS_COLOUR, "bus"), "undirected"],
  ]);
  addLegend(legend, "Targets while dragging", [
    [badge("compatible", ""), "may connect"],
    [badge("incompatible", ""), "refused, by a rule or the backend"],
    [badge("occupied", ""), "limit reached"],
    [badge("pending", ""), "waiting for the backend"],
    [badge("choice", ""), "pick a kind"],
  ]);
  addLegend(legend, "Links", [
    ["solid", "live"],
    ["dashed", "averaged"],
  ]);

  // 8. State: the rules as a table, and a log of refusals and backend answers.
  const state = page.section("state");
  const rulesHeading = document.createElement("h3");
  rulesHeading.textContent = "What may connect";
  const rules = rulesTable(
    [
      { key: "number", side: "out" },
      { key: "event", side: "out" },
      { key: "bus", side: "(either)" },
    ],
    (a, b) => a === b,
  );
  const limits = document.createElement("p");
  limits.className = "g-help";
  limits.textContent = "Rows: where a link starts. Columns: where it ends.";
  const logHeading = document.createElement("h3");
  logHeading.textContent = "Refusals and backend answers";
  state.append(rulesHeading, rules, limits, logHeading);
  const log = createLog(state);
  // A refusal reaches the app as an event, whichever rule said no.
  const offRejected = view.on("connection-rejected", ({ rejection }) =>
    log.add("refused", `${rejection.message} (${rejection.code})`),
  );

  // Errors after dispose are expected (the model is gone); any other one surfaces.
  seedLinks().catch((error: unknown) => {
    if (!disposed) throw error;
  });

  return () => {
    disposed = true;
    offRejected();
    offPorts();
    offScheme();
    view.dispose();
    graph.dispose();
    model = undefined;
    root.replaceChildren();
  };
}
