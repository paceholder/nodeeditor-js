/**
 * Default connection policy.
 *
 * Checks, in order:
 * 1. Both ports exist, belong to their nodes, and are different ports.
 * 2. Direction: two undirected ports are allowed; an output and an input are accepted
 *    and normalized so `from` is the output; anything else is a direction mismatch.
 * 3. Equal `typeKey`.
 * 4. No self-loop on one node, unless `selfLoops` is enabled.
 * 5. No duplicate: ordered pairs when directed, unordered when undirected, unless
 *    `parallel` is enabled.
 * 6. Attachment limit at each port, ignoring the connection being replaced.
 *
 * The kind of the plan is the proposal's kind, else `kindOf(from, to)` when the app gives one,
 * else `default`.
 *
 * Cycles through different nodes are never checked, so they are allowed. Apps replace
 * the policy object, or wrap this one and delegate to it.
 *
 * Messages are for people (the connect preview shows them): ports by label and nodes by
 * title, an ID only when there is nothing else. Codes and entity IDs carry the facts.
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
   * The kind of an accepted connection, from its two ports in the plan's orientation. Asked
   * only when the proposal names no kind. Unset: the kind is `default`. See
   * `kindFromSharedType`.
   */
  readonly kindOf?: (from: PortRecord, to: PortRecord) => string;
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

/** `"in" of Mixer`, or `port p3 of Mixer` for a port without a label. */
function portName(graph: GraphReader, port: PortRecord): string {
  const owner = nodeName(graph, port.node);
  return port.label
    ? `"${port.label}" of ${owner}`
    : `port ${port.id} of ${owner}`;
}

/** The direction word in front of a port name: `input "in" of Mixer`. */
const directed = (graph: GraphReader, port: PortRecord) =>
  `${port.direction} ${portName(graph, port)}`;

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

function isDuplicate(
  graph: GraphReader,
  from: PortId,
  to: PortId,
  unordered: boolean,
  proposal: ConnectionProposal,
): boolean {
  return graph
    .connectionsOfPort(from)
    .some(
      (c) =>
        c.id !== proposal.replacing &&
        ((c.from.port === from && c.to.port === to) ||
          (unordered && c.from.port === to && c.to.port === from)),
    );
}

export function createDefaultConnectionPolicy(
  options: DefaultPolicyOptions = {},
): ConnectionPolicy {
  const selfLoops = options.selfLoops ?? false;
  const parallel = options.parallel ?? false;
  const { kindOf } = options;
  return {
    evaluate(proposal, graph) {
      const a = graph.getPort(proposal.from.port);
      const b = graph.getPort(proposal.to.port);
      if (!a || !b) {
        const missing = a ? proposal.to.port : proposal.from.port;
        return refuse("unknown-entity", `Port ${missing} does not exist`, [
          missing,
        ]);
      }
      if (a.node !== proposal.from.node || b.node !== proposal.to.node) {
        return refuse(
          "port-node-mismatch",
          "A port does not belong to the node named in its endpoint",
          [a.id, b.id],
        );
      }
      if (a.id === b.id) {
        return refuse("same-port", "A port cannot connect to itself", [a.id]);
      }

      const undirected =
        a.direction === "undirected" && b.direction === "undirected";
      const forward = a.direction === "output" && b.direction === "input";
      const backward = a.direction === "input" && b.direction === "output";
      if (!undirected && !forward && !backward) {
        return refuse(
          "direction-mismatch",
          `Cannot connect ${directed(graph, a)} to ${directed(graph, b)}`,
          [a.id, b.id],
        );
      }
      if (a.typeKey !== b.typeKey) {
        return refuse(
          "type-mismatch",
          `Port types differ: "${a.typeKey}" and "${b.typeKey}"`,
          [a.id, b.id],
        );
      }
      if (!selfLoops && a.node === b.node) {
        return refuse(
          "self-loop",
          `Two ports of ${nodeName(graph, a.node)} cannot be joined`,
          [a.node],
        );
      }
      const swap = backward;
      const [src, dst] = swap ? [b, a] : [a, b];
      if (
        !parallel &&
        isDuplicate(graph, src.id, dst.id, undirected, proposal)
      ) {
        return refuse(
          "duplicate-connection",
          `${capitalized(portName(graph, src))} and ${portName(graph, dst)} are already connected`,
          [src.id, dst.id],
        );
      }
      for (const port of [src, dst]) {
        if (occupied(graph, port, proposal)) {
          return refuse(
            "capacity-exhausted",
            `${capitalized(directed(graph, port))} is full`,
            [port.id],
          );
        }
      }
      return {
        kind: "accept",
        plan: {
          from: swap ? proposal.to : proposal.from,
          to: swap ? proposal.from : proposal.to,
          connectionKind: proposal.kind ?? kindOf?.(src, dst) ?? "default",
          auxiliary: [],
        },
      };
    },
  };
}
