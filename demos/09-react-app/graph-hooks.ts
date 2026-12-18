// Small hooks over the model for what the entity hooks do not cover: which nodes of a type
// exist, which node is wired to each input, and the values arriving there. Each one is
// useSyncExternalStore over the model's change events: the model is the store.
import type { GraphModel, NodeId } from "@paceholder/nodeeditor-js";
import { useRef, useSyncExternalStore } from "react";
import { flowOf } from "../shared/dataflow-ports.js";

/** Re-read `read` after every committed change; the result is kept while its key is equal. */
function useModelValue<T>(
  model: GraphModel,
  read: () => { readonly key: string; readonly value: T },
): T {
  const cache = useRef<{ key: string; value: T } | undefined>(undefined);
  return useSyncExternalStore(
    (notify) => {
      const offChange = model.on("change", notify);
      const offReset = model.on("reset", notify);
      return () => {
        offChange();
        offReset();
      };
    },
    () => {
      const next = read();
      if (cache.current?.key !== next.key) cache.current = next;
      return cache.current.value;
    },
  );
}

/** IDs of the nodes of one type, following paste, delete and undo. */
export function useNodesOfType(
  model: GraphModel,
  type: string,
): readonly NodeId[] {
  return useModelValue(model, () => {
    const ids = model.reader
      .nodes()
      .filter((n) => n.type === type)
      .map((n) => n.id);
    return { key: ids.join(","), value: ids };
  });
}

export interface WiredInput {
  readonly label: string;
  /** The node wired to this input, if any. */
  readonly source: NodeId | undefined;
}

/** For each input port of `node`: its label and the node at the other end of its wire. */
export function useWiredSources(
  model: GraphModel,
  node: NodeId,
): readonly WiredInput[] {
  return useModelValue(model, () => {
    const inputs = model.reader
      .portsOf(node)
      .filter((p) => flowOf(p) === "input")
      .map((p) => {
        // The wire's other end, whichever end was drawn first.
        const ends = model.reader.connectionsOfPort(p.id)[0]?.ends;
        const other = ends?.[0].port === p.id ? ends[1] : ends?.[0];
        return { label: p.label ?? "in", source: other?.node };
      });
    return {
      key: inputs.map((i) => `${i.label}:${i.source ?? ""}`).join(","),
      value: inputs,
    };
  });
}

/** The committed value of the node wired to each input; 0 for an unconnected input. */
export function useArrivingValues(
  model: GraphModel,
  sources: readonly (NodeId | undefined)[],
  read: (id: NodeId) => number,
): readonly number[] {
  return useModelValue(model, () => {
    const values = sources.map((s) => (s === undefined ? 0 : read(s)));
    return { key: values.join(","), value: values };
  });
}
