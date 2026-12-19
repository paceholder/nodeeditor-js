/**
 * The decorations of each entity, asked of the policy once and kept until the entity or one of
 * its first neighbours is a different record (records are replaced on every edit), its
 * direction changes, or the app invalidates it. While the model's revision is unchanged an
 * answer is reused without looking at any record, so a frame costs one lookup per entity.
 *
 * When the decoration policy or the direction policy throws, the entity keeps no decorations
 * at the records read, and the error is thrown once to the caller, which reports it: the
 * policy is asked again only when one of those records changes or the entity is invalidated.
 */
import type {
  ConnectionDirection,
  ConnectionId,
  ConnectionRecord,
  Endpoint,
  GraphReader,
  NodeId,
  NodeRecord,
} from "../../../core/index.js";
import type {
  ConnectionDecoration,
  ConnectionDecorationInput,
  DecorationPolicy,
  NodeDecoration,
} from "./decoration-types.js";

const NONE: readonly never[] = Object.freeze([]);

interface Entry<D> {
  readonly revision: number;
  readonly generation: number;
  readonly records: readonly unknown[];
  readonly decorations: readonly D[];
}

export interface DecorationCache {
  node(node: NodeRecord): readonly NodeDecoration[];
  connection(connection: ConnectionRecord): readonly ConnectionDecoration[];
  /**
   * The decorations a connection of this kind between these ends would have, with the
   * direction the model's policy would give it: for the wire a connect gesture draws over a
   * port that accepts it. Not kept beyond the next different question.
   */
  proposed(
    connection: Pick<ConnectionRecord, "kind" | "ends">,
  ): readonly ConnectionDecoration[];
  /** Ask the policy again about these entities (they read app state outside the model). */
  invalidate(ids: readonly string[]): void;
}

export interface DecorationCacheDeps {
  readonly reader: GraphReader;
  readonly policy: DecorationPolicy;
  readonly directionOf?: (id: ConnectionId) => ConnectionDirection | undefined;
  readonly directionOfProposal?: (
    ends: readonly [Endpoint, Endpoint],
    kind: string,
  ) => ConnectionDirection | undefined;
}

function same(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

export function createDecorationCache(
  deps: DecorationCacheDeps,
): DecorationCache {
  const { reader, policy } = deps;
  const nodes = new Map<NodeId, Entry<NodeDecoration>>();
  const connections = new Map<ConnectionId, Entry<ConnectionDecoration>>();
  const generations = new Map<string, number>();
  let bound = 1024;
  // The first error an app policy threw during the current question, thrown once it is cached.
  let failure: { readonly error: unknown } | undefined;
  const guarded = <T>(f: () => T, fallback: T): T => {
    try {
      return f();
    } catch (error) {
      failure ??= { error };
      return fallback;
    }
  };
  const settle = <T>(value: T): T => {
    const f = failure;
    failure = undefined;
    if (f) throw f.error;
    return value;
  };
  // The last proposal asked, so a drag over one port asks the policy once.
  let lastProposal:
    | {
        key: string;
        revision: number;
        decorations: readonly ConnectionDecoration[];
      }
    | undefined;

  /** Drop entries of deleted entities once the caches outgrow their bound. */
  const prune = (): void => {
    for (const id of [...nodes.keys()])
      if (!reader.getNode(id)) nodes.delete(id);
    for (const id of [...connections.keys()])
      if (!reader.getConnection(id)) connections.delete(id);
    for (const id of [...generations.keys()])
      if (!nodes.has(id as NodeId) && !connections.has(id as ConnectionId))
        generations.delete(id);
    bound = Math.max(1024, 2 * (nodes.size + connections.size));
  };

  function cached<D, K extends string>(
    map: Map<K, Entry<D>>,
    id: K,
    records: () => readonly unknown[],
    ask: () => readonly D[],
  ): readonly D[] {
    const revision = reader.revision();
    const generation = generations.get(id) ?? 0;
    const hit = map.get(id);
    if (hit && hit.generation === generation) {
      if (hit.revision === revision) return hit.decorations;
      const now = records();
      if (same(hit.records, now)) {
        map.set(id, { ...hit, revision });
        return hit.decorations;
      }
    }
    const decorations = guarded(ask, NONE as readonly D[]);
    map.set(id, { revision, generation, records: records(), decorations });
    if (nodes.size + connections.size > bound) prune();
    return decorations;
  }

  return {
    node(node) {
      const ask = policy.node;
      if (!ask) return NONE;
      const neighbours = () => ({
        ports: reader.portsOf(node.id),
        connections: reader.connectionsOfNode(node.id),
      });
      return settle(
        cached(
          nodes,
          node.id,
          () => {
            const n = neighbours();
            return [node, ...n.ports, ...n.connections];
          },
          () => ask({ node, ...neighbours() }),
        ),
      );
    },
    connection(connection) {
      const ask = policy.connection;
      if (!ask) return NONE;
      const input = (): ConnectionDecorationInput | undefined => {
        const [a, b] = connection.ends;
        const pa = reader.getPort(a.port);
        const pb = reader.getPort(b.port);
        const na = reader.getNode(a.node);
        const nb = reader.getNode(b.node);
        if (!pa || !pb || !na || !nb) return undefined;
        return {
          connection,
          ports: [pa, pb],
          nodes: [na, nb],
          direction: guarded(
            () => deps.directionOf?.(connection.id),
            undefined,
          ),
        };
      };
      return settle(
        cached(
          connections,
          connection.id,
          () => {
            const i = input();
            return i
              ? [connection, ...i.ports, ...i.nodes, i.direction]
              : [connection];
          },
          () => {
            const i = input();
            // A direction policy that threw leaves the connection undecorated.
            return i && !failure ? ask(i) : NONE;
          },
        ),
      );
    },
    proposed(connection) {
      const ask = policy.connection;
      if (!ask) return NONE;
      const [a, b] = connection.ends;
      const key = `${connection.kind}|${a.node}|${a.port}|${b.node}|${b.port}`;
      const revision = reader.revision();
      if (lastProposal?.key === key && lastProposal.revision === revision)
        return lastProposal.decorations;
      const pa = reader.getPort(a.port);
      const pb = reader.getPort(b.port);
      const na = reader.getNode(a.node);
      const nb = reader.getNode(b.node);
      const decorations =
        pa && pb && na && nb
          ? guarded(
              () =>
                ask({
                  connection,
                  ports: [pa, pb],
                  nodes: [na, nb],
                  direction: guarded(
                    () =>
                      deps.directionOfProposal?.(
                        connection.ends,
                        connection.kind,
                      ),
                    undefined,
                  ),
                }),
              NONE,
            )
          : NONE;
      lastProposal = { key, revision, decorations };
      return settle(decorations);
    },
    invalidate(ids) {
      for (const id of ids) generations.set(id, (generations.get(id) ?? 0) + 1);
      lastProposal = undefined;
    },
  };
}
