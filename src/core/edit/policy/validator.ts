/**
 * Commit-time connection revalidation.
 *
 * Re-evaluates the policy against the staged post-patch state for every connection the
 * patch adds, re-points, or leaves attached to a port whose type or signature changed.
 * Commands, raw patches and undo all pass through here, so no route bypasses the policy.
 * External-origin patches are skipped: their authority has already decided. A connection
 * whose validator verdict is missing or pending is refused (`pending-validation`), except for
 * undo and redo, which restore a state that was accepted before; a cached rejection still
 * applies to them.
 */
import type { ConnectionId } from "../../base/ids/ids.js";
import { type Rejection, rejectionOf } from "../../base/result.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { ConnectionRecord } from "../../data/model/records.js";
import type { PatchOp } from "../../data/patch/types.js";
import type { PatchValidator } from "../../data/patch/validator.js";
import { hideConnection } from "./hide-connection.js";
import type { ConnectionPolicy } from "./types.js";
import type { VerdictProposal } from "./verdict-types.js";

/** Why a stored connection is not acceptable, or undefined if the policy accepts it. */
export function revalidate(
  policy: ConnectionPolicy,
  graph: GraphReader,
  connection: ConnectionRecord,
  reconnected = false,
): Rejection | undefined {
  const outcome = policy.evaluate(
    {
      ends: connection.ends,
      kind: connection.kind,
      ...(reconnected && { replacing: connection.id }),
    },
    hideConnection(graph, connection.id),
  );
  switch (outcome.kind) {
    case "reject":
      return outcome.rejection;
    case "choice":
      return rejectionOf(
        "choice-required",
        `Connection ${connection.id} needs a choice between ${outcome.alternatives.length} plans`,
        [connection.id],
      );
    case "pending":
      return rejectionOf("pending-validation", outcome.reason, [connection.id]);
    case "accept":
      return undefined;
  }
}

/**
 * Why a stored connection whose port changed type or signature is no longer acceptable. The
 * connection policy re-checks it, but a missing backend verdict does not refuse it: the
 * backend judged the wire when it was made and is the authority, so it is not asked again.
 */
export function revalidateKept(
  policy: ConnectionPolicy,
  graph: GraphReader,
  connection: ConnectionRecord,
): Rejection | undefined {
  const refused = revalidate(policy, graph, connection);
  return refused?.code === "pending-validation" ? undefined : refused;
}

/**
 * A connection to check, whether the patch moves an end of an existing one, and whether it
 * is an existing one checked only because a port of it changed type or signature.
 */
interface Checked {
  readonly connection: ConnectionRecord;
  readonly reconnected: boolean;
  readonly kept: boolean;
}

function connectionsToCheck(
  staged: GraphReader,
  ops: readonly PatchOp[],
): readonly Checked[] {
  const found = new Map<ConnectionId, Checked>();
  const take = (
    c: ConnectionRecord | undefined,
    reconnected = false,
    kept = false,
  ) => {
    if (c && !found.has(c.id))
      found.set(c.id, { connection: c, reconnected, kept });
  };
  for (const op of ops) {
    if (op.entity === "connection") {
      if (op.op === "add") take(staged.getConnection(op.record.id));
      else if (op.op === "update" && op.fields.ends)
        take(staged.getConnection(op.id), true);
    } else if (
      op.entity === "port" &&
      op.op === "update" &&
      (op.fields.type || op.fields.signature)
    ) {
      for (const c of staged.connectionsOfPort(op.id)) take(c, false, true);
    }
  }
  return [...found.values()];
}

/**
 * The connections among the patch's that still lack a validator verdict, as the plans the
 * validator would be asked about. Paste and duplicate use it to tell the caller what to
 * verify before repeating the command; their connections do not exist yet, so only the
 * staged graph can name them.
 */
export function proposalsAwaitingVerdict(
  policy: ConnectionPolicy,
  staged: GraphReader,
  ops: readonly PatchOp[],
): readonly VerdictProposal[] {
  const waiting: VerdictProposal[] = [];
  for (const { connection: c, reconnected, kept } of connectionsToCheck(
    staged,
    ops,
  )) {
    if (kept) continue;
    const outcome = policy.evaluate(
      {
        ends: c.ends,
        kind: c.kind,
        ...(reconnected && { replacing: c.id }),
      },
      hideConnection(staged, c.id),
    );
    if (outcome.kind !== "pending") continue;
    const plan = outcome.plan;
    const replacing = reconnected ? { replacing: c.id } : {};
    waiting.push(
      plan
        ? {
            ends: plan.ends,
            kind: plan.connectionKind,
            ...replacing,
          }
        : { ends: c.ends, kind: c.kind, ...replacing },
    );
  }
  return waiting;
}

export function createPolicyValidator(
  policy: ConnectionPolicy,
): PatchValidator {
  return {
    validate(staged, patch, context) {
      if (context.origin === "external") return undefined;
      for (const { connection: c, reconnected, kept } of connectionsToCheck(
        staged,
        patch.ops,
      )) {
        const refused = revalidate(policy, staged, c, reconnected);
        if (!refused) continue;
        const restoring =
          context.origin === "undo" || context.origin === "redo";
        // A missing verdict never refuses a restored wire, nor a kept wire whose port changed.
        if ((restoring || kept) && refused.code === "pending-validation")
          continue;
        return refused;
      }
      return undefined;
    },
  };
}
