/**
 * Atomic patch application.
 *
 * Pipeline: stage every operation, check reference integrity, run validators, then commit
 * the staged result in one structure batch. Everything before the commit leaves the structure
 * untouched, so any rejection means "nothing changed". The structure itself neither validates
 * nor rolls back, which is why all checks happen first.
 */
import { idCountersProblem } from "../../base/ids/id-generator.js";
import type {
  ConnectionId,
  GroupId,
  NodeId,
  PortId,
} from "../../base/ids/ids.js";
import {
  err,
  ok,
  type Rejection,
  type Result,
  reject,
} from "../../base/result.js";
import type { GraphStructure } from "../model/graph-structure.js";
import type { GraphReader } from "../model/reader.js";
import { applyOp } from "./apply-ops.js";
import { checkIntegrity } from "./integrity.js";
import { movedEnds } from "./moved-ends.js";
import { createStagedState, type StagedWrite } from "./stage.js";
import type {
  AppliedPatch,
  ChangedIds,
  ChangeOrigin,
  Patch,
  PatchOp,
} from "./types.js";
import type { PatchValidator } from "./validator.js";

export interface ApplyContext {
  readonly origin: ChangeOrigin;
  readonly operationId: string;
}

/**
 * Changed IDs: touched entities, the nodes at both ends of touched connections, and the
 * groups a touched node belongs to, joined or left.
 */
export function changedIds(ops: readonly PatchOp[]): ChangedIds {
  const nodes = new Set<NodeId>();
  const ports = new Set<PortId>();
  const connections = new Set<ConnectionId>();
  const groups = new Set<GroupId>();
  for (const op of ops) {
    const id = op.op === "update" ? op.id : op.record.id;
    if (op.entity === "node") {
      nodes.add(id as NodeId);
      const named =
        op.op === "update"
          ? [op.fields.group?.old, op.fields.group?.new]
          : [op.record.group];
      for (const group of named) if (group !== undefined) groups.add(group);
    } else if (op.entity === "port") ports.add(id as PortId);
    else if (op.entity === "group") groups.add(id as GroupId);
    else {
      connections.add(id as ConnectionId);
      const moved = op.op === "update" ? movedEnds(op.fields.ends) : undefined;
      const ends = moved
        ? [...moved.old, ...moved.new]
        : op.op === "update"
          ? []
          : op.record.ends;
      for (const end of ends) if (end) nodes.add(end.node);
    }
  }
  return {
    nodes: [...nodes],
    ports: [...ports],
    connections: [...connections],
    groups: [...groups],
  };
}

function commit(
  structure: GraphStructure,
  writes: readonly StagedWrite[],
): ReadonlyMap<string, number> {
  const assigned = new Map<string, number>();
  const baseSeq = (w: StagedWrite): number | undefined =>
    w.kind === "node"
      ? structure.nodes.seqOf(w.id)
      : w.kind === "port"
        ? structure.ports.seqOf(w.id)
        : w.kind === "connection"
          ? structure.connections.seqOf(w.id)
          : structure.groups.seqOf(w.id);
  structure.batch((tx) => {
    for (const w of writes) {
      const current = baseSeq(w);
      if (current === undefined) continue;
      // An explicit different seq means the entity is re-added: drop it first.
      if (w.record !== undefined && (w.seq === undefined || w.seq === current))
        continue;
      if (w.kind === "node") tx.removeNode(w.id);
      else if (w.kind === "port") tx.removePort(w.id);
      else if (w.kind === "connection") tx.removeConnection(w.id);
      else tx.removeGroup(w.id);
    }
    for (const w of writes) {
      if (w.record === undefined) continue;
      const options = w.seq === undefined ? undefined : { seq: w.seq };
      const seq =
        w.kind === "node"
          ? tx.putNode(w.record, options)
          : w.kind === "port"
            ? tx.putPort(w.record, options)
            : w.kind === "connection"
              ? tx.putConnection(w.record, options)
              : tx.putGroup(w.record, options);
      assigned.set(w.id, seq);
    }
  });
  return assigned;
}

/**
 * Validate and apply `patch`. On success the returned patch has `seq` filled in on every
 * add; on failure the structure is unchanged.
 */
export function applyPatch(
  structure: GraphStructure,
  reader: GraphReader,
  patch: Patch,
  validators: readonly PatchValidator[],
  context: ApplyContext,
): Result<AppliedPatch, Rejection> {
  if (!Array.isArray(patch.ops)) {
    return reject("malformed-record", "Patch ops must be an array");
  }
  const badCounters =
    patch.idCounters === undefined
      ? undefined
      : idCountersProblem(patch.idCounters);
  if (badCounters) return reject("malformed-record", `Patch ${badCounters}`);
  const stage = createStagedState(reader);
  for (const op of patch.ops) {
    const rejection = applyOp(stage, op);
    if (rejection) return err(rejection);
  }
  const broken = checkIntegrity(stage, patch.ops);
  if (broken) return err(broken);
  for (const validator of validators) {
    const refused = validator.validate(stage, patch, {
      ...context,
      before: reader,
    });
    if (refused) return err(refused);
  }
  const assigned = commit(structure, stage.writes());
  const ops = patch.ops.map((op): PatchOp => {
    if (op.op !== "add" || op.seq !== undefined) return op;
    const seq = assigned.get(op.record.id);
    return seq === undefined ? op : { ...op, seq };
  });
  const applied: Patch =
    patch.idCounters === undefined
      ? { ops }
      : { ops, idCounters: patch.idCounters };
  return ok({
    patch: applied,
    changed: changedIds(ops),
    revision: structure.revision(),
  });
}
