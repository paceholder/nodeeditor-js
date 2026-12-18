/**
 * Snapshot diff (building block for snapshot synchronization).
 *
 * `diffSnapshot(from, to)` returns the patch that turns the current read model into the
 * target snapshot, in one linear pass. Operation order: remove absent connections, remove
 * absent ports, remove absent nodes, remove absent groups, add groups, add nodes, add
 * ports, update surviving nodes, ports and groups, update surviving connections in place
 * (they keep their ID), add connections. Membership travels as the node's `group` field.
 * Integrity is checked on the final staged state, so the order only has to keep removes
 * ahead of re-adds of the same ID. Removes carry the current record and `seq`. A
 * connection's two ends carry no order, so a snapshot that only swaps them is not a
 * change and the model keeps its order.
 *
 * `to` must be a validated snapshot (`validateSnapshot`). Added entities get fresh `seq`
 * values when the patch is applied, so they sort after existing ones; paint order is
 * still driven by `z`. Order among equal-`z` nodes is not represented by any patch field
 * and is therefore not diffed.
 *
 * With `codecs`, payloads of a type with a codec are compared as JSON (`diff-payload.ts`);
 * a codec failure makes the result an error list instead of a patch.
 */
import type {
  ConnectionId,
  GroupId,
  NodeId,
  PortId,
} from "../../base/ids/ids.js";
import { err, ok, type Result } from "../../base/result.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { Payload } from "../../data/model/records.js";
import { sameEnds } from "../../data/patch/moved-ends.js";
import type {
  ConnectionFieldChanges,
  GroupFieldChanges,
  NodeFieldChanges,
  Patch,
  PatchOp,
  PortFieldChanges,
} from "../../data/patch/types.js";
import { createPayloadDiffer } from "./diff-payload.js";
import { cloneJson, jsonEqual } from "./json-value.js";
import {
  connectionToRecord,
  groupToRecord,
  nodeToRecord,
  portToRecord,
} from "./records.js";
import type { PayloadCodecRegistry } from "./snapshot-errors.js";
import type {
  GraphSnapshot,
  PortSnapshot,
  SnapshotError,
} from "./snapshot-types.js";

export interface DiffOptions {
  /** The codecs the model's payloads were loaded with. */
  readonly codecs?: PayloadCodecRegistry;
}

type Changes = Record<string, { old?: unknown; new?: unknown }>;

/** Old/new pairs for the listed fields that differ; undefined when none do. */
function diffFields(
  current: object,
  wanted: object,
  keys: readonly string[],
): Changes | undefined {
  const out: Changes = {};
  for (const key of keys) {
    const was = (current as Record<string, unknown>)[key];
    const now = (wanted as Record<string, unknown>)[key];
    if (jsonEqual(was, now)) continue;
    out[key] = {
      ...(was === undefined ? {} : { old: was }),
      ...(now === undefined ? {} : { new: cloneJson(now) }),
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

const NODE_KEYS = [
  "type",
  "position",
  "size",
  "rotation",
  "mirrored",
  "z",
  "title",
  "status",
  "capabilities",
  "group",
  "ports",
  "payload",
] as const;
const PORT_KEYS = [
  "type",
  "limit",
  "label",
  "name",
  "signature",
  "placement",
] as const;
const NODE_KEYS_BUT_PAYLOAD = NODE_KEYS.filter((k) => k !== "payload");
/** `ends` is compared as an unordered pair below: swapped ends are not a change. */
const CONNECTION_KEYS = ["kind", "route"] as const;
const GROUP_KEYS = ["title", "locked", "pinned", "style"] as const;

export function diffSnapshot(
  from: GraphReader,
  to: GraphSnapshot,
  options: DiffOptions = {},
): Result<Patch, readonly SnapshotError[]> {
  const errors: SnapshotError[] = [];
  const payloads = createPayloadDiffer(options.codecs, errors);
  const wantNodes = new Map(to.nodes.map((n) => [n.id, n]));
  const wantConnections = new Map(to.connections.map((c) => [c.id, c]));
  const wantPorts = new Map<string, { port: PortSnapshot; owner: string }>();
  for (const n of to.nodes) {
    for (const port of n.ports) wantPorts.set(port.id, { port, owner: n.id });
  }

  const removals: PatchOp[] = [];
  const adds: PatchOp[] = [];
  const updates: PatchOp[] = [];
  const connectionUpdates: PatchOp[] = [];
  const connectionAdds: PatchOp[] = [];
  const seq = (id: NodeId | PortId | ConnectionId | GroupId): number =>
    from.seqOf(id) ?? 0;

  for (const c of from.connections()) {
    if (!wantConnections.has(c.id)) {
      removals.push({
        op: "remove",
        entity: "connection",
        record: c,
        seq: seq(c.id),
      });
    }
  }
  for (const p of from.ports()) {
    if (wantPorts.get(p.id)?.owner !== p.node) {
      removals.push({
        op: "remove",
        entity: "port",
        record: p,
        seq: seq(p.id),
      });
    }
  }
  for (const n of from.nodes()) {
    if (!wantNodes.has(n.id)) {
      removals.push({
        op: "remove",
        entity: "node",
        record: n,
        seq: seq(n.id),
      });
    }
  }

  const wantGroups = new Set((to.groups ?? []).map((g) => g.id));
  for (const g of from.groups()) {
    if (!wantGroups.has(g.id)) {
      removals.push({
        op: "remove",
        entity: "group",
        record: g,
        seq: seq(g.id),
      });
    }
  }
  for (const snap of to.groups ?? []) {
    const current = from.getGroup(snap.id as GroupId);
    const wanted = groupToRecord(snap);
    if (!current) {
      adds.push({ op: "add", entity: "group", record: wanted });
      continue;
    }
    const fields = diffFields(current, wanted, GROUP_KEYS);
    if (fields) {
      updates.push({
        op: "update",
        entity: "group",
        id: current.id,
        fields: fields as GroupFieldChanges,
      });
    }
  }

  const portAdds: PatchOp[] = [];
  to.nodes.forEach((snap, i) => {
    const current = from.getNode(snap.id as NodeId);
    const at = `nodes[${i}].payload`;
    const coded = payloads.hasCodec(snap.type);
    if (!current) {
      const payload = payloads.added(snap, at);
      if (payload !== undefined)
        adds.push({
          op: "add",
          entity: "node",
          record: nodeToRecord(snap, payload),
        });
    } else {
      const fields: Changes =
        diffFields(
          current,
          nodeToRecord(snap, snap.payload as Payload),
          coded ? NODE_KEYS_BUT_PAYLOAD : NODE_KEYS,
        ) ?? {};
      const payload = coded
        ? payloads.changed(current.payload, snap, at)
        : undefined;
      if (payload) fields.payload = payload;
      if (Object.keys(fields).length > 0) {
        updates.push({
          op: "update",
          entity: "node",
          id: current.id,
          fields: fields as NodeFieldChanges,
        });
      }
    }
    for (const port of snap.ports) {
      const existing = from.getPort(port.id as PortId);
      const wanted = portToRecord(port, snap.id);
      if (existing?.node !== wanted.node) {
        portAdds.push({ op: "add", entity: "port", record: wanted });
        continue;
      }
      const fields = diffFields(existing, wanted, PORT_KEYS);
      if (fields) {
        updates.push({
          op: "update",
          entity: "port",
          id: existing.id,
          fields: fields as PortFieldChanges,
        });
      }
    }
  });

  for (const snap of to.connections) {
    const current = from.getConnection(snap.id as ConnectionId);
    const wanted = connectionToRecord(snap);
    if (!current) {
      connectionAdds.push({ op: "add", entity: "connection", record: wanted });
      continue;
    }
    const fields: Changes = diffFields(current, wanted, CONNECTION_KEYS) ?? {};
    if (!sameEnds(current.ends, wanted.ends)) {
      fields.ends = { old: current.ends, new: cloneJson(wanted.ends) };
    }
    if (Object.keys(fields).length > 0) {
      connectionUpdates.push({
        op: "update",
        entity: "connection",
        id: current.id,
        fields: fields as ConnectionFieldChanges,
      });
    }
  }

  const ops = [
    ...removals,
    ...adds,
    ...portAdds,
    ...updates,
    ...connectionUpdates,
    ...connectionAdds,
  ];
  if (errors.length > 0) return err(errors);
  return ok(to.idCounters ? { ops, idCounters: to.idCounters } : { ops });
}
