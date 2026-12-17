/**
 * Conversion between the backend's format and the editor's.
 *
 * The backend keeps its own two lists; the backend turns them into a library snapshot for every
 * sync and turns endpoints back into pin references for backend calls. The library document
 * format is never stored.
 */
import {
  createNodeTypeRegistry,
  type Endpoint,
  type GraphSnapshot,
  type NodeTypeRegistry,
  SNAPSHOT_FORMAT,
} from "../../index.js";
import type { BackendDocument, PinRef, StoredPin } from "./backend.js";

/** Every node of this backend is drawn at one size; the backend keeps no sizes. */
const SIZE = { width: 80, height: 40 } as const;

/** The node kinds the backend offers, registered so the editor can paint and connect them. */
export function backendRegistry(): NodeTypeRegistry {
  const registry = createNodeTypeRegistry();
  for (const [type, label] of [
    ["source", "Source"],
    ["relay", "Relay"],
    ["sink", "Sink"],
  ] as const) {
    // The backend names nodes and pins, so the `ports` factory never runs for a creation;
    // the snapshot brings each node's ports.
    registry.register({ type, label, defaultSize: SIZE, ports: () => [] });
  }
  return registry;
}

const portOf = (pin: StoredPin) => ({
  id: pin.id,
  direction: pin.dir === "in" ? ("input" as const) : ("output" as const),
  type: "flow",
});

export function toSnapshot(doc: BackendDocument): GraphSnapshot {
  return {
    format: SNAPSHOT_FORMAT,
    version: 1,
    nodes: doc.nodes.map((n) => ({
      id: n.id,
      type: n.kind,
      position: { x: n.x, y: n.y },
      size: SIZE,
      title: n.label,
      ports: n.pins.map(portOf),
      payload: null,
    })),
    // A link runs from an output pin (`a`) to an input pin (`b`).
    connections: doc.links.map((l) => ({
      id: l.id,
      ends: [
        { node: l.a.node, port: l.a.pin },
        { node: l.b.node, port: l.b.pin },
      ],
    })),
  };
}

export const pinOf = (end: Endpoint): PinRef => ({
  node: end.node,
  pin: end.port,
});
