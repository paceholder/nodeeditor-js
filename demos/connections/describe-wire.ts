// Plain-language lines for the panel: what the selected wire is, and what the last change
// did to a wire. Everything is read from the model: the reader for the current state, and
// the committed patch of a "change" event for what moved.
import type {
  ChangeOrigin,
  ConnectionRecord,
  Endpoint,
  GraphReader,
  Patch,
} from "@paceholder/nodeeditor-js";

/** "Splitter.left": the node's title and the port's label. */
export function endpointName(reader: GraphReader, end: Endpoint): string {
  const node = reader.getNode(end.node)?.title ?? "a removed node";
  const port = reader.getPort(end.port)?.label ?? "?";
  return `${node}.${port}`;
}

/** "Splitter.left → Left.in". */
export function wireName(reader: GraphReader, wire: ConnectionRecord): string {
  return `${endpointName(reader, wire.ends[0])} → ${endpointName(reader, wire.ends[1])}`;
}

/**
 * How the wire's path is decided. The model stores the segments a user pinned, not the
 * drawn path, so the count is of pinned segments (each drag pins one).
 */
export function routeText(wire: ConnectionRecord): string {
  const pins = wire.route?.length ?? 0;
  if (pins === 0) return "automatic";
  return `edited, ${pins} pinned segment${pins === 1 ? "" : "s"}`;
}

const PREFIX: Readonly<Record<ChangeOrigin, string>> = {
  local: "",
  undo: "Undo: ",
  redo: "Redo: ",
  external: "From elsewhere: ",
};

/**
 * One line for a committed change that touched a wire, or undefined when it touched none
 * (a node move changes no connection record, even though its wires are drawn anew).
 */
export function describeWireChange(
  patch: Patch,
  origin: ChangeOrigin,
  reader: GraphReader,
): string | undefined {
  for (const op of patch.ops) {
    if (op.entity !== "connection") continue;
    let text: string | undefined;
    if (op.op === "add") {
      text = `Connected ${wireName(reader, op.record)} (${op.record.kind})`;
    } else if (op.op === "remove") {
      text = `Deleted ${wireName(reader, op.record)}`;
    } else {
      const wire = reader.getConnection(op.id);
      const { ends, route } = op.fields;
      // The end that moved is the one whose port changed.
      const moved = ends?.old?.find((e, i) => e.port !== ends.new?.[i]?.port);
      if (wire && moved) {
        text =
          `Reconnected ${wireName(reader, wire)} ` +
          `(was ${endpointName(reader, moved)})`;
      } else if (wire && route) {
        text = `Route of ${wireName(reader, wire)}: ${routeText(wire)}`;
      }
    }
    if (text !== undefined) return PREFIX[origin] + text;
  }
  return undefined;
}
