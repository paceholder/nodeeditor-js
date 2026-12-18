/**
 * Default connection policy.
 *
 * Generic checks, in order:
 * 1. Both ports exist, belong to their nodes, and are different ports.
 * 2. The ports may meet: equal `type`, or, when the app gives `compatible`, whatever that
 *    function answers (it replaces the type check; a reason it returns becomes an
 *    `incompatible` rejection).
 * 3. No self-loop on one node, unless `selfLoops` is enabled.
 * 4. No duplicate, whatever the order of the two ports, unless `parallel` is enabled.
 * 5. Attachment limit at each port, ignoring the connection being replaced.
 *
 * The policy never reads a port's signature and never turns a connection round: the plan's
 * ends are the proposed order. The kind of the plan is the proposal's kind, else
 * `kindOf(first, second)` when the app gives one, else `default`.
 *
 * Cycles through different nodes are never checked, so they are allowed. Apps replace
 * the policy object, or wrap this one and delegate to it.
 *
 * Messages are for people (the connect preview shows them): ports by label, else name, and
 * nodes by title, an ID only when there is nothing else. Codes and entity IDs carry the facts.
 */
import type { NodeId, PortId } from "../../base/ids/ids.js";
import { rejectionOf } from "../../base/result.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { PortRecord } from "../../data/model/records.js";
import type {
  ConnectionPolicy,
  ConnectionProposal,
  PolicyOutcome,
} from "./types.js";

export interface DefaultPolicyOptions {
  /** Allow a connection between two ports of the same node. Default false. */
  readonly selfLoops?: boolean;
  /** Allow several connections between the same two ports. Default false. */
  readonly parallel?: boolean;
  /**
   * Whether two ports may meet, given in the order proposed: `true`, or the reason they
   * may not, which becomes the message of an `incompatible` rejection. Any other answer
   * (`false`, an empty string) also rejects, with the message "These ports do not fit". When given it
   * replaces the check for equal types; the other checks still apply. It must give the
   * same answer for both orders, because the user may drag from either port, and it must be
   * pure and fast, because the connect gesture calls it while the pointer moves.
   */
  readonly compatible?: (
    first: PortRecord,
    second: PortRecord,
  ) => true | string;
  /**
   * The kind of an accepted connection, from its two ports in the plan's order. Asked
   * only when the proposal names no kind. Unset: the kind is `default`. It must answer the
   * same for both orders, since the kind is part of the verdict key. See
   * `kindFromSharedType`.
   */
  readonly kindOf?: (first: PortRecord, second: PortRecord) => string;
}

const refuse = (
  code: Parameters<typeof rejectionOf>[0],
  message: string,
  entities: readonly string[],
): PolicyOutcome => ({
  kind: "reject",
  rejection: rejectionOf(code, message, entities),
});

/** A node's title, or its type when it has none. */
function nodeName(graph: GraphReader, id: NodeId): string {
  const node = graph.getNode(id);
  return node?.title ?? node?.type ?? id;
}

/**
 * A port in words: its label, else its name, else its ID. `"in" of Mixer`, or
 * `port p3 of Mixer` for a port with neither label nor name.
 */
function portName(graph: GraphReader, port: PortRecord): string {
  const owner = nodeName(graph, port.node);
  const words = port.label || port.name;
  return words ? `"${words}" of ${owner}` : `port ${port.id} of ${owner}`;
}

const capitalized = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

function occupied(
  graph: GraphReader,
  port: PortRecord,
  proposal: ConnectionProposal,
): boolean {
  if (port.limit === "unlimited") return false;
  const used = graph
    .connectionsOfPort(port.id)
    .filter((c) => c.id !== proposal.replacing).length;
  return used >= port.limit;
}

/** Whether another connection already joins the two ports, in either order. */
function isDuplicate(
  graph: GraphReader,
  first: PortId,
  second: PortId,
  proposal: ConnectionProposal,
): boolean {
  return graph.connectionsOfPort(first).some((c) => {
    const [a, b] = c.ends;
    return (
      c.id !== proposal.replacing &&
      ((a.port === first && b.port === second) ||
        (a.port === second && b.port === first))
    );
  });
}

/** Why two ports may not meet, or undefined when they may. */
function mismatch(
  graph: GraphReader,
  a: PortRecord,
  b: PortRecord,
  compatible: DefaultPolicyOptions["compatible"],
): PolicyOutcome | undefined {
  if (compatible) {
    // A plain-JS app may answer `false` or anything else: only `true` accepts.
    const answer: unknown = compatible(a, b);
    if (answer === true) return undefined;
    const reason =
      typeof answer === "string" && answer !== ""
        ? answer
        : "These ports do not fit";
    return refuse("incompatible", reason, [a.id, b.id]);
  }
  if (a.type === b.type) return undefined;
  return refuse(
    "type-mismatch",
    `${capitalized(portName(graph, a))} carries "${a.type}" and ${portName(graph, b)} carries "${b.type}"`,
    [a.id, b.id],
  );
}

export function createDefaultConnectionPolicy(
  options: DefaultPolicyOptions = {},
): ConnectionPolicy {
  const selfLoops = options.selfLoops ?? false;
  const parallel = options.parallel ?? false;
  const { kindOf, compatible } = options;
  return {
    evaluate(proposal, graph) {
      const [first, second] = proposal.ends;
      const a = graph.getPort(first.port);
      const b = graph.getPort(second.port);
      if (!a || !b) {
        const missing = a ? second.port : first.port;
        return refuse("unknown-entity", `Port ${missing} does not exist`, [
          missing,
        ]);
      }
      if (a.node !== first.node || b.node !== second.node) {
        return refuse(
          "port-node-mismatch",
          "A port does not belong to the node named in its endpoint",
          [a.id, b.id],
        );
      }
      if (a.id === b.id) {
        return refuse("same-port", "A port cannot connect to itself", [a.id]);
      }
      const refused = mismatch(graph, a, b, compatible);
      if (refused) return refused;
      if (!selfLoops && a.node === b.node) {
        return refuse(
          "self-loop",
          `Two ports of ${nodeName(graph, a.node)} cannot be joined`,
          [a.node],
        );
      }
      if (!parallel && isDuplicate(graph, a.id, b.id, proposal)) {
        return refuse(
          "duplicate-connection",
          `${capitalized(portName(graph, a))} and ${portName(graph, b)} are already connected`,
          [a.id, b.id],
        );
      }
      for (const port of [a, b]) {
        if (occupied(graph, port, proposal)) {
          return refuse(
            "capacity-exhausted",
            `${capitalized(portName(graph, port))} is full`,
            [port.id],
          );
        }
      }
      return {
        kind: "accept",
        plan: {
          ends: [first, second],
          connectionKind: proposal.kind ?? kindOf?.(a, b) ?? "default",
          auxiliary: [],
        },
      };
    },
  };
}
