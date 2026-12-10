// The host's starting document: four steps in a row, as the host would send it. The host
// names its entities h1, h2, ...; the editor never makes up a node ID here.
import {
  type ConnectionSnapshot,
  FORMAT_VERSION,
  type GraphSnapshot,
  type NodeSnapshot,
  SNAPSHOT_FORMAT,
} from "@paceholder/nodeeditor-js";

const TITLES = ["Collect", "Check", "Approve", "Publish"];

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
      { id: next(), direction: "input", typeKey: "flow", label: "in" },
      { id: next(), direction: "output", typeKey: "flow", label: "out" },
    ],
    payload: null,
  }));
  const connections: ConnectionSnapshot[] = [];
  for (let i = 0; i + 1 < nodes.length; i += 1) {
    const from = nodes[i];
    const to = nodes[i + 1];
    if (!from || !to) continue;
    connections.push({
      id: next(),
      from: { node: from.id, port: from.ports[1]?.id ?? "" },
      to: { node: to.id, port: to.ports[0]?.id ?? "" },
    });
  }
  return {
    format: SNAPSHOT_FORMAT,
    version: FORMAT_VERSION,
    nodes,
    connections,
  };
}
