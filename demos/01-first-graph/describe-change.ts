// A longer line for the undo list than the model's own label ("Move", "Connect"): the
// label names the action, and the committed patch says what it touched. Names of entities
// that are gone come from the patch (a remove carries the whole record); the others come
// from the reader, which already shows the committed state when the "change" event runs.
import type {
  ConnectionId,
  ConnectionRecord,
  Endpoint,
  GraphReader,
  NodeId,
  NodeRecord,
  Patch,
  Payload,
  PortId,
  PortRecord,
} from "@paceholder/nodeeditor-js";

/** "Output", "Source A and Filter", "3 nodes (Source A, Filter, …)". */
function names(titles: readonly string[]): string {
  if (titles.length === 1) return titles[0] ?? "";
  if (titles.length === 2) return `${titles[0]} and ${titles[1]}`;
  return `${titles.length} nodes (${titles.slice(0, 2).join(", ")}, …)`;
}

const fields = (p: Payload | undefined): Readonly<Record<string, Payload>> =>
  p !== null && typeof p === "object" && !Array.isArray(p)
    ? (p as Readonly<Record<string, Payload>>)
    : {};

/** "value 30 → 55" for the first top-level payload field that changed to a plain value. */
function firstFieldChange(
  before: Payload | undefined,
  after: Payload | undefined,
): string | undefined {
  const a = fields(before);
  const b = fields(after);
  for (const key of Object.keys(b)) {
    const now = b[key];
    if (now === a[key] || (now !== null && typeof now === "object")) continue;
    return `${key} ${String(a[key] ?? "unset")} → ${String(now)}`;
  }
  return undefined;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function describeChange(
  label: string,
  patch: Patch,
  reader: GraphReader,
): string {
  const addedNodes: NodeRecord[] = [];
  const removedNodes = new Map<NodeId, NodeRecord>();
  const removedPorts = new Map<PortId, PortRecord>();
  const addedConnections: ConnectionRecord[] = [];
  const removedConnections: ConnectionRecord[] = [];
  const updatedConnections: ConnectionId[] = [];
  const updatedNodes = new Set<NodeId>();
  let renamed: { old?: string; new?: string } | undefined;
  let data: { old?: Payload; new?: Payload } | undefined;
  for (const op of patch.ops) {
    if (op.op === "add" && op.entity === "node") addedNodes.push(op.record);
    else if (op.op === "remove" && op.entity === "node")
      removedNodes.set(op.record.id, op.record);
    else if (op.op === "remove" && op.entity === "port")
      removedPorts.set(op.record.id, op.record);
    else if (op.op === "add" && op.entity === "connection")
      addedConnections.push(op.record);
    else if (op.op === "remove" && op.entity === "connection")
      removedConnections.push(op.record);
    else if (op.op === "update" && op.entity === "connection")
      updatedConnections.push(op.id);
    else if (op.op === "update" && op.entity === "node") {
      updatedNodes.add(op.id);
      if (op.fields.title) renamed = op.fields.title;
      if (op.fields.payload) data = op.fields.payload;
    } else if (op.op === "update" && op.entity === "group" && op.fields.title)
      renamed = op.fields.title;
  }

  const title = (id: NodeId) => {
    const node = removedNodes.get(id) ?? reader.getNode(id);
    return node?.title ?? node?.type ?? "a node";
  };
  const endpoint = (e: Endpoint) => {
    const port = removedPorts.get(e.port) ?? reader.getPort(e.port);
    return `${title(e.node)}.${port?.label ?? "port"}`;
  };
  const link = (c: ConnectionRecord) =>
    `${endpoint(c.ends[0])} → ${endpoint(c.ends[1])}`;

  if (addedNodes.length > 0) {
    const verb = label.startsWith("Create") ? "Create" : label;
    return `${verb} ${names(addedNodes.map((n) => n.title ?? n.type))}`;
  }
  if (removedNodes.size > 0) {
    const lost = removedConnections.length;
    return (
      `${label} ${names([...removedNodes.keys()].map(title))}` +
      (lost > 0 ? ` and ${plural(lost, "connection")}` : "")
    );
  }
  if (renamed)
    return `Rename ${renamed.old ?? "untitled"} to ${renamed.new ?? "untitled"}`;
  if (data && updatedNodes.size === 1) {
    const [id] = updatedNodes;
    const change = firstFieldChange(data.old, data.new);
    const name = id === undefined ? "a node" : title(id);
    return change ? `Set ${name} ${change}` : `Edit data of ${name}`;
  }
  if (addedConnections.length === 1 && removedConnections.length === 0) {
    const [added] = addedConnections;
    if (added) return `${label} ${link(added)}`;
  }
  if (removedConnections.length === 1 && addedConnections.length === 0) {
    const [removed] = removedConnections;
    if (removed) return `Disconnect ${link(removed)}`;
  }
  if (removedConnections.length > 1 && addedConnections.length === 0)
    return `${label} ${plural(removedConnections.length, "connection")}`;
  if (updatedConnections.length === 1 && updatedNodes.size === 0) {
    const id = updatedConnections[0];
    const now = id === undefined ? undefined : reader.getConnection(id);
    if (now) return `${label} ${link(now)}`;
  }
  if (updatedNodes.size > 0)
    return `${label} ${names([...updatedNodes].map(title))}`;
  return label;
}
