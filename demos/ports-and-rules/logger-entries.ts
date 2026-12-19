// Dynamic ports: the Logger's inputs are added and removed at run time. `setPorts` states
// the ports a node should have; a port with an `id` is kept (its connections too) and one
// without is new, so adding a port renumbers nothing.
import type {
  GraphModel,
  NodeId,
  PortEdit,
  PortSpec,
} from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

/** The card geometry's defaults: a 28-unit title bar, then 24 units per port row. */
const TITLE_BAR = 28;
const ROW = 24;
export const MIN_ENTRIES = 1;
export const MAX_ENTRIES = 6;

/** One Logger input. Unlike an ordinary input, it takes any number of connections. */
export const entrySpec = (n: number): PortSpec =>
  dataflow.inputPort("event", { label: `entry ${n}`, limit: "unlimited" });

/** A card tall enough for `rows` port rows, with a little room below. */
export const heightFor = (rows: number) => TITLE_BAR + ROW * rows + 14;

export const entryCount = (model: GraphModel, logger: NodeId) =>
  model.reader.portsOf(logger).length;

/**
 * Add an entry, or remove the last one with its connections. The port change and the
 * resize that makes room go into one patch, so one Undo takes both back. The resize is
 * checked like the user's own, so the Logger's type allows resizing.
 */
export function changeEntries(
  model: GraphModel,
  logger: NodeId,
  delta: 1 | -1,
): void {
  const record = model.reader.getNode(logger);
  if (!record) return;
  const ports = model.reader.portsOf(logger);
  const count = ports.length + delta;
  if (count < MIN_ENTRIES || count > MAX_ENTRIES) return;
  const keep = delta === 1 ? ports : ports.slice(0, -1);
  // `setPorts` takes the whole port: a field left out would be reset.
  const desired: PortEdit[] = keep.map((p) => ({
    id: p.id,
    type: p.type,
    limit: p.limit,
    ...(p.label === undefined ? {} : { label: p.label }),
    ...(p.signature === undefined ? {} : { signature: p.signature }),
  }));
  if (delta === 1) desired.push(entrySpec(count));

  // `affected: "remove"` deletes the connections of a removed port; "reject" would refuse.
  const planned = model.plan({
    kind: "setPorts",
    node: logger,
    ports: desired,
    affected: "remove",
  });
  if (planned.kind !== "ready") return;
  const size = { width: record.size.width, height: heightFor(count) };
  model.submit(
    {
      ...planned.patch,
      ops: [
        ...planned.patch.ops,
        {
          op: "update",
          entity: "node",
          id: logger,
          fields: { size: { old: record.size, new: size } },
        },
      ],
    },
    { label: delta === 1 ? "Add Logger entry" : "Remove Logger entry" },
  );
}
