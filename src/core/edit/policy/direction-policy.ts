/**
 * Connection direction: which way a connection goes, worked out from the model on demand by a
 * policy the app gives. Direction does not mean that anything moves along the wire; a
 * generalization in a class diagram and a transition between states have one too. The library
 * never reads port signatures itself and never stores a direction: the answer is cached per
 * connection and worked out again only when the connection, one of its ports or one of their
 * nodes is a different record (records are replaced, never changed, on every edit).
 */
import type { ConnectionId, PortId } from "../../base/ids/ids.js";
import { MisuseError } from "../../base/result.js";
import type { GraphReader } from "../../data/model/reader.js";
import type {
  ConnectionRecord,
  Endpoint,
  NodeRecord,
  PortRecord,
} from "../../data/model/records.js";

/**
 * One way: a tail and a head, each named by its port. Both ways: a head at each end. A
 * connection without a direction has none of these (`undefined`).
 */
export type ConnectionDirection =
  | { readonly way: "one"; readonly tail: PortId; readonly head: PortId }
  | { readonly way: "both" };

/** A connection and its first neighbours, in the order of the connection's ends. */
export interface ConnectionNeighbours {
  readonly connection: Pick<ConnectionRecord, "kind" | "ends">;
  readonly ports: readonly [PortRecord, PortRecord];
  readonly nodes: readonly [NodeRecord, NodeRecord];
}

/** The app's answer for one connection; `undefined` means no direction. */
export type ConnectionDirectionPolicy = (
  neighbours: ConnectionNeighbours,
) => ConnectionDirection | undefined;

export interface DirectionReader {
  /** The direction of a connection; `undefined` for none or for an unknown connection. */
  of(connection: ConnectionId): ConnectionDirection | undefined;
  /**
   * The direction a connection of `kind` between these ends would have, for a connection that
   * does not exist yet (the one being drawn). Not cached.
   */
  proposed(
    ends: readonly [Endpoint, Endpoint],
    kind: string,
  ): ConnectionDirection | undefined;
}

interface Cached {
  readonly records: readonly unknown[];
  readonly direction: ConnectionDirection | undefined;
}

function neighboursOf(
  reader: GraphReader,
  connection: Pick<ConnectionRecord, "kind" | "ends">,
): ConnectionNeighbours | undefined {
  const [a, b] = connection.ends;
  const pa = reader.getPort(a.port);
  const pb = reader.getPort(b.port);
  const na = reader.getNode(a.node);
  const nb = reader.getNode(b.node);
  if (!pa || !pb || !na || !nb) return undefined;
  return { connection, ports: [pa, pb], nodes: [na, nb] };
}

/** Throws when the policy names ports that are not the connection's two ends. */
function checked(
  answer: ConnectionDirection | undefined,
  n: ConnectionNeighbours,
): ConnectionDirection | undefined {
  if (answer === undefined || answer.way === "both") return answer;
  const [a, b] = n.ports;
  const ok =
    (answer.tail === a.id && answer.head === b.id) ||
    (answer.tail === b.id && answer.head === a.id);
  if (!ok) {
    throw new MisuseError(
      "A connection direction policy must name the connection's two ports as tail and head",
    );
  }
  return answer;
}

export function createDirectionReader(
  reader: GraphReader,
  policy: ConnectionDirectionPolicy | undefined,
): DirectionReader {
  const cache = new Map<ConnectionId, Cached>();
  // Entries of deleted connections are dropped once the cache outgrows this bound.
  let bound = 1024;
  const prune = (): void => {
    for (const id of [...cache.keys()])
      if (!reader.getConnection(id)) cache.delete(id);
    bound = Math.max(1024, 2 * cache.size);
  };
  const same = (a: readonly unknown[], b: readonly unknown[]): boolean =>
    a.every((r, i) => r === b[i]);
  return {
    of(id) {
      if (!policy) return undefined;
      const connection = reader.getConnection(id);
      const n = connection ? neighboursOf(reader, connection) : undefined;
      if (!n) {
        cache.delete(id);
        return undefined;
      }
      const records = [n.connection, ...n.ports, ...n.nodes];
      const hit = cache.get(id);
      if (hit && same(hit.records, records)) return hit.direction;
      const direction = checked(policy(n), n);
      cache.set(id, { records, direction });
      if (cache.size > bound) prune();
      return direction;
    },
    proposed(ends, kind) {
      if (!policy) return undefined;
      const n = neighboursOf(reader, { kind, ends });
      return n ? checked(policy(n), n) : undefined;
    },
  };
}
