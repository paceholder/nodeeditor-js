// The backend's starting document: four steps in a row, as the backend would send it. The backend
// names its entities h1, h2, ...; the editor never makes up a node ID here.
import {
  type ConnectionSnapshot,
  FORMAT_VERSION,
  type GraphSnapshot,
  type NodeSnapshot,
  SNAPSHOT_FORMAT,
} from "@paceholder/nodeeditor-js";

const TITLES = ["Collect", "Check", "Approve", "Publish"];
/**
 * Steps the backend marks as required in its own data. `payload` is the app's: the library
 * stores, saves and copies it but never reads it. "Server protects required steps" reads
 * this mark in the demo's capability policy.
 */
const REQUIRED = new Set(["Collect", "Publish"]);

/** Whether the backend marked this node as required (`payload.required`). */
export function isRequired(node: { readonly payload: unknown }): boolean {
  const p = node.payload;
  return (
    typeof p === "object" &&
    p !== null &&
    "required" in p &&
    p.required === true
  );
}

export function startingDocument(): GraphSnapshot {
  let counter = 0;
  const next = () => `h${++counter}`;
  const nodes: NodeSnapshot[] = TITLES.map((title, i) => ({
    id: next(),
    type: "step",
    title,
    position: { x: i * 200, y: (i % 2) * 60 },
    size: { width: 140, height: 64 },
    ports: [
      { id: next(), type: "flow", label: "in", signature: { flow: "input" } },
      { id: next(), type: "flow", label: "out", signature: { flow: "output" } },
    ],
    payload: REQUIRED.has(title) ? { required: true } : null,
  }));
  const connections: ConnectionSnapshot[] = [];
  for (let i = 0; i + 1 < nodes.length; i += 1) {
    const from = nodes[i];
    const to = nodes[i + 1];
    if (!from || !to) continue;
    connections.push({
      id: next(),
      ends: [
        { node: from.id, port: from.ports[1]?.id ?? "" },
        { node: to.id, port: to.ports[0]?.id ?? "" },
      ],
    });
  }
  return {
    format: SNAPSHOT_FORMAT,
    version: FORMAT_VERSION,
    nodes,
    connections,
  };
}
