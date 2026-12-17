/**
 * From a submitted edit to backend calls.
 *
 * The backend decodes each submission into named intents and maps every intent to backend
 * operations. One submission (one user gesture) becomes one atomic backend batch, so the
 * backend either takes the whole gesture or refuses it. Intents this backend has no call for
 * make the whole submission unsupported.
 */
import {
  decodeIntents,
  type GraphReader,
  type Intent,
  type Rejection,
  rejectionOf,
  type Submission,
} from "../../index.js";
import type { BackendOp, BackendReply } from "./backend.js";
import { pinOf } from "./convert.js";

export type Mapped =
  | { readonly ok: true; readonly ops: readonly BackendOp[] }
  | { readonly ok: false; readonly rejection: Rejection };

const unsupported = (what: string): Mapped => ({
  ok: false,
  rejection: rejectionOf("unsupported-command", `This backend cannot ${what}`),
});

function opsOf(
  intent: Intent,
  reader: GraphReader,
): readonly BackendOp[] | string {
  switch (intent.kind) {
    case "move":
      // The backend keeps no routes, so the route changes folded into the move are ignored.
      return intent.nodes.map((m) => ({
        op: "move-node",
        id: m.node,
        x: m.new.x,
        y: m.new.y,
      }));
    case "delete":
      return [
        ...intent.connections.map((c) => ({
          op: "remove-link" as const,
          id: c.id,
        })),
        ...intent.nodes.map((n) => ({ op: "remove-node" as const, id: n.id })),
      ];
    case "connect":
      return [
        {
          op: "add-link",
          id: intent.connection.id,
          a: pinOf(intent.connection.ends[0]),
          b: pinOf(intent.connection.ends[1]),
        },
      ];
    case "disconnect":
      return [{ op: "remove-link", id: intent.connection.id }];
    case "reconnect": {
      // The read model already shows the edit when the intent carries no ends.
      const now = reader.getConnection(intent.connection);
      if (!now) return "reconnect a connection that is gone";
      const [first, second] = intent.ends?.new ?? now.ends;
      return [
        {
          op: "relink",
          id: intent.connection,
          a: pinOf(first),
          b: pinOf(second),
        },
      ];
    }
    case "resize":
      return "resize nodes";
    case "rotate":
      return "rotate nodes";
    case "mirror":
      return "mirror nodes";
    case "create-node":
      return "take nodes named by the editor";
    case "other":
      return "backend this kind of change";
  }
}

/**
 * The backend batch for one submission. `onSubmit` runs right after the edit is displayed,
 * so `reader` already shows it; command patches carry every old value the decoder needs.
 */
export function mapSubmission(
  submission: Submission,
  reader: GraphReader,
): Mapped {
  const ops: BackendOp[] = [];
  for (const intent of decodeIntents(submission, reader)) {
    const mapped = opsOf(intent, reader);
    if (typeof mapped === "string") return unsupported(mapped);
    ops.push(...mapped);
  }
  return { ok: true, ops };
}

/** A backend refusal as a library rejection; the adapter fills in the entities. */
export function rejectionOfReply(
  reply: Extract<BackendReply, { ok: false }>,
): Rejection {
  switch (reply.code) {
    case "already-linked":
      return rejectionOf("duplicate-connection", reply.message);
    case "id-in-use":
      return rejectionOf("connection-id-claimed", reply.message);
    case "not-found":
      return rejectionOf("unknown-entity", reply.message);
    case "bad-kind":
      return rejectionOf("unknown-type", reply.message);
  }
}
