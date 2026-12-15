/**
 * Maps a planner verdict for a connect proposal to a presentation state (D7).
 * The policy decides; this only names the outcome so previews can draw it.
 */
import type {
  Endpoint,
  GraphReader,
  PatchOp,
  PlanResult,
} from "../../../core/index.js";
import type { ConnectionEvaluation } from "./tool-types.js";

export const NO_MODEL_EVALUATION: ConnectionEvaluation = {
  state: "unavailable",
  occupiedMark: false,
  reason: "No editable model is bound",
  code: undefined,
};

export function evaluationOf(
  plan: PlanResult,
  target: Endpoint,
  reader: GraphReader,
): ConnectionEvaluation {
  switch (plan.kind) {
    case "ready": {
      const connectionKind = kindOfPatch(plan.patch.ops);
      return {
        state: "compatible",
        occupiedMark: reader.connectionsOfPort(target.port).length > 0,
        reason: undefined,
        code: undefined,
        ...(connectionKind === undefined ? {} : { connectionKind }),
      };
    }
    case "rejected": {
      const { code, message } = plan.rejection;
      const state =
        code === "capacity-exhausted"
          ? "occupied"
          : code === "capability-denied"
            ? "unavailable"
            : "incompatible";
      return { state, occupiedMark: false, reason: message, code };
    }
    case "pending":
      return pending(plan.reason, plan.missing[0]?.kind);
    case "choice":
      // Release asks the app's chooser, if any; without one nothing is committed.
      return {
        state: "choice",
        occupiedMark: false,
        reason: "Several connections are possible; a choice is required",
        code: undefined,
        alternatives: plan.alternatives,
      };
    // Neither is the plan of a connection.
    case "history":
    case "delegated":
      return { ...pending(undefined), state: "incompatible" };
  }
}

function pending(
  reason: string | undefined,
  connectionKind?: string,
): ConnectionEvaluation {
  return {
    state: "pending",
    occupiedMark: false,
    reason,
    code: undefined,
    ...(connectionKind === undefined ? {} : { connectionKind }),
  };
}

/** The kind a ready connect or reconnect gives its connection, when the patch says. */
function kindOfPatch(ops: readonly PatchOp[]): string | undefined {
  for (const op of ops) {
    if (op.entity !== "connection") continue;
    if (op.op === "add") return op.record.kind;
    if (op.op === "update" && op.fields.kind) return op.fields.kind.new;
  }
  return undefined;
}
