/** moveAndConnect planner: a move and the connections it makes, as one edit. */
import type { PatchOp } from "../../data/patch/types.js";
import type { VerdictProposal } from "../policy/verdict-types.js";
import { planConnect } from "./connect.js";
import { stagedAfter } from "./dry-run.js";
import { ready, rejectedWith } from "./ops.js";
import { planMoveNodes } from "./transform-nodes.js";
import type { PlannerFor, PlanResult } from "./types.js";

/**
 * The move is planned as `moveNodes` plans it, and each connection as `connect` plans it, on
 * the graph as the move and the connections before it leave it, so two connections cannot
 * share the last place of a port. All or nothing: the first rejection rejects the command;
 * otherwise a connection that needs a choice returns that choice, and missing verdicts are
 * listed together.
 */
export const planMoveAndConnect: PlannerFor<"moveAndConnect"> = (
  command,
  ctx,
) => {
  const { moves, membership, connects } = command;
  const move = planMoveNodes(
    {
      kind: "moveNodes",
      moves,
      ...(membership === undefined ? {} : { membership }),
    },
    ctx,
  );
  if (move.kind !== "ready") return move;
  const ops: PatchOp[] = [...move.patch.ops];
  const missing: VerdictProposal[] = [];
  let reason: string | undefined;
  let choice: PlanResult | undefined;
  for (const connect of connects) {
    const staged = stagedAfter(ctx.reader, { ops });
    if ("code" in staged) return rejectedWith(staged);
    const plan = planConnect(
      { kind: "connect", ...connect },
      { ...ctx, reader: staged },
    );
    switch (plan.kind) {
      case "ready":
        ops.push(...plan.patch.ops);
        break;
      case "choice":
        choice ??= plan;
        break;
      case "pending":
        reason ??= plan.reason;
        missing.push(...plan.missing);
        break;
      default:
        return plan;
    }
  }
  if (choice) return choice;
  if (reason !== undefined) return { kind: "pending", reason, missing };
  return ready("Move and connect", ops, ctx.ids);
};
