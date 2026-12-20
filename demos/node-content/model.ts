// The graph of demo 5: Switch nodes wired to Lamp nodes, and a Level node wired to a Tank.
// A Switch keeps `on` and a Level keeps `value` in its payload, the app's data the library
// stores but never reads. Plain library calls; nothing here draws.
import {
  type Command,
  createGraphModel,
  type GraphModel,
  kindFromSharedType,
  type NodeId,
  type NodeRecord,
  type Payload,
  type PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

type Flow = dataflow.DataflowSignature["flow"];

export const SWITCH = "switch";
export const LAMP = "lamp";
export const LEVEL = "level";
export const TANK = "tank";

/** One field of a node's payload, when the payload is an object. */
export function payloadField(
  node: NodeRecord | undefined,
  key: string,
): unknown {
  const payload = node?.payload;
  if (payload === null || typeof payload !== "object" || Array.isArray(payload))
    return undefined;
  return (payload as { readonly [key: string]: unknown })[key];
}

/** The node's payload with one field replaced, other fields kept. */
export function withField(
  node: NodeRecord,
  key: string,
  value: Payload,
): Payload {
  const payload = node.payload;
  const base =
    payload !== null && typeof payload === "object" && !Array.isArray(payload)
      ? payload
      : {};
  return { ...base, [key]: value };
}

export const isOn = (node: NodeRecord | undefined): boolean =>
  payloadField(node, "on") === true;

export function levelValue(node: NodeRecord | undefined): number {
  const value = payloadField(node, "value");
  return typeof value === "number" ? value : 0;
}

/** The nodes wired into the input ports of `node`, in port order. */
function sourcesOf(model: GraphModel, node: NodeId): NodeRecord[] {
  return dataflow
    .inputsOf(model.reader, node)
    .flatMap((p) =>
      model.reader
        .connectionsOfPort(p.id)
        .map((c) => (c.ends[0].port === p.id ? c.ends[1] : c.ends[0])),
    )
    .flatMap((end) => model.reader.getNode(end.node) ?? []);
}

// The page's own computation. The library has no data flow: it stores nodes, ports and
// wires, and the page reads the wires to decide what a Lamp or a Tank shows, as an app would.

/** A lamp is lit when any switch wired into it is on. */
export function lampLit(model: GraphModel, lamp: NodeId): boolean {
  return sourcesOf(model, lamp).some(
    (source) => source.type === SWITCH && isOn(source),
  );
}

/** The value a tank shows: the Level wired into it, or undefined when nothing is. */
/** The level a Tank shows; `shown` may add a value still being dragged. */
export function tankLevel(
  model: GraphModel,
  tank: NodeId,
  shown: (level: NodeRecord) => number = levelValue,
): number | undefined {
  const source = sourcesOf(model, tank).find((s) => s.type === LEVEL);
  return source === undefined ? undefined : shown(source);
}

export function createDemoModel(): GraphModel {
  const model = createGraphModel({
    // A wire takes the type its ports share as its kind, so the theme can colour it.
    connectionPolicy: dataflow.policy({ kindOf: kindFromSharedType }),
  });
  const port = (flow: Flow, type: string, label: string): PortSpec =>
    (flow === "input" ? dataflow.inputPort : dataflow.outputPort)(type, {
      label,
    });
  // Sizes leave room for what is drawn in the body: the HTML control under the title bar of
  // a Switch or a Level, the bulb of a Lamp and the vessel of a Tank.
  const types = [
    [SWITCH, "Switch", 150, 76, [port("output", "signal", "out")]],
    [LAMP, "Lamp", 130, 100, [port("input", "signal", "in")]],
    [LEVEL, "Level", 150, 76, [port("output", "level", "out")]],
    [TANK, "Tank", 130, 140, [port("input", "level", "in")]],
  ] as const;
  for (const [type, label, width, height, ports] of types) {
    model.registry.register({
      type,
      label,
      defaultSize: { width, height },
      ports: () => ports,
    });
  }

  // Starting content, applied with `history: "skip"` so it is not an undo step.
  const seed = (command: Command) => {
    const planned = model.plan(command);
    if (planned.kind !== "ready")
      throw new Error(`cannot seed ${command.kind}`);
    const result = model.submit(planned.patch, { history: "skip" });
    if (result.status !== "accepted") throw new Error("seed was not accepted");
    return result.changed;
  };
  const node = (
    type: string,
    title: string,
    x: number,
    y: number,
    payload?: Payload,
  ): NodeId => {
    const id = seed({
      kind: "createNode",
      type,
      title,
      position: { x, y },
      ...(payload === undefined ? {} : { payload }),
    }).nodes[0];
    if (id === undefined) throw new Error(`${title} was not created`);
    return id;
  };
  const wire = (from: NodeId, to: NodeId) => {
    const out = model.reader.portsOf(from)[0];
    const into = model.reader.portsOf(to)[0];
    if (!out || !into) throw new Error("a seed node has no port");
    seed({
      kind: "connect",
      ends: [
        { node: from, port: out.id },
        { node: to, port: into.id },
      ],
    });
  };
  const switch1 = node(SWITCH, "Switch 1", 0, 0, { on: true });
  const switch2 = node(SWITCH, "Switch 2", 0, 130, { on: false });
  const lamp1 = node(LAMP, "Lamp 1", 260, -12);
  const lamp2 = node(LAMP, "Lamp 2", 260, 118);
  const level = node(LEVEL, "Level", 0, 290, { value: 60 });
  const tank = node(TANK, "Tank", 260, 258);
  wire(switch1, lamp1);
  wire(switch2, lamp2);
  wire(level, tank);
  return model;
}
