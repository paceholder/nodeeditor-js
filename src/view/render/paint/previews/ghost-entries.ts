/**
 * Ghost entries for drag previews (D6, D8). A preview that draws nodes
 * at a hypothetical placement hides them and their incident connections from the scene
 * layer, then paints replacements on the interaction layer: the changed node entries,
 * and incident connections re-routed between the changed anchors and the anchors of
 * nodes that stay where they are, each with the router of its kind. Each end carries the
 * group frame it leaves (`exitFrame`), from the groups the preview shows when it shows any.
 */
import {
  type ConnectionEntry,
  type ConnectionId,
  exitFrame,
  type GeometryScene,
  type GraphReader,
  type GroupId,
  type NodeEntry,
  type NodeId,
  type Rect,
  type RouteConstraint,
  type RouteEnd,
  type RouterRegistry,
  translateConstraints,
} from "../../../../core/index.js";

export interface GhostSource {
  readonly reader: GraphReader;
  readonly scene: Pick<GeometryScene, "node" | "connection" | "group">;
  readonly routers: Pick<RouterRegistry, "get">;
}

/** Groups as a preview shows them: who belongs where, and the frames drawn. */
export interface GhostGroups {
  groupOf(node: NodeId): GroupId | undefined;
  frameOf(group: GroupId): Rect<"world"> | undefined;
}

/** The groups of the stored document, for previews that change no membership or frame. */
function storedGroups(source: GhostSource): GhostGroups {
  return {
    groupOf: (node) => source.scene.node(node)?.record.group,
    frameOf: (group) => source.scene.group(group)?.frame,
  };
}

/** IDs the scene layer must skip while a preview draws `nodes`: them and their paths. */
export function previewedEntityIds(
  reader: GraphReader,
  nodes: readonly NodeId[],
): Set<string> {
  const ids = new Set<string>();
  for (const id of nodes) {
    ids.add(id);
    for (const c of reader.connectionsOfNode(id)) ids.add(c.id);
  }
  return ids;
}

/**
 * The pins a ghost routes with: a connection whose two ends both move shifts them by the
 * mean node offset, as the move command will; otherwise they stay.
 */
function ghostPins(
  e: ConnectionEntry,
  changed: ReadonlyMap<string, NodeEntry>,
  source: GhostSource,
): readonly RouteConstraint[] {
  const route = e.record.route ?? [];
  const [first, second] = e.record.ends;
  const a = changed.get(first.node);
  const b = changed.get(second.node);
  const was = (n: string) => source.scene.node(n as NodeId)?.record.position;
  const wasA = was(first.node);
  const wasB = was(second.node);
  if (route.length === 0 || !a || !b || !wasA || !wasB) return route;
  const dx = (a.record.position.x - wasA.x + b.record.position.x - wasB.x) / 2;
  const dy = (a.record.position.y - wasA.y + b.record.position.y - wasB.y) / 2;
  return translateConstraints(route, dx, dy);
}

/** `e` routed between the changed anchors and those of nodes that stay where they are. */
export function ghostConnection(
  e: ConnectionEntry,
  changed: ReadonlyMap<string, NodeEntry>,
  source: GhostSource,
  pins: readonly RouteConstraint[] = ghostPins(e, changed, source),
  groups: GhostGroups = storedGroups(source),
): ConnectionEntry | undefined {
  const [firstEnd, secondEnd] = e.record.ends;
  const end = (
    node: NodeId,
    port: string,
    other: NodeId,
  ): RouteEnd | undefined => {
    const entry = changed.get(node) ?? source.scene.node(node);
    const a = entry?.anchors.find((x) => x.portId === port);
    if (!a || !entry) return undefined;
    const frame = exitFrame(
      groups.groupOf(node),
      groups.groupOf(other),
      groups.frameOf,
    );
    return {
      position: a.position,
      normal: a.normal,
      body: entry.bodyBounds,
      ...(frame ? { frame } : {}),
    };
  };
  const first = end(firstEnd.node, firstEnd.port, secondEnd.node);
  const second = end(secondEnd.node, secondEnd.port, firstEnd.node);
  if (!first || !second) return undefined;
  const { path, outcome, realized } = source.routers
    .get(e.record.kind)
    .route({ first, second, constraints: pins });
  const { realized: _stale, ...rest } = e;
  return {
    ...rest,
    path,
    route: outcome,
    ...(realized ? { realized } : {}),
    paintedBounds: undefined,
  };
}

/**
 * Incident connections of the changed nodes, each once, routed to the new anchors; only
 * those `include` accepts when it is given.
 */
export function ghostConnections(
  changed: ReadonlyMap<string, NodeEntry>,
  source: GhostSource,
  groups: GhostGroups = storedGroups(source),
  include: (connection: ConnectionEntry) => boolean = () => true,
): ConnectionEntry[] {
  const out: ConnectionEntry[] = [];
  const seen = new Set<string>();
  for (const id of changed.keys()) {
    for (const c of source.reader.connectionsOfNode(id as NodeId)) {
      if (seen.has(c.id)) continue;
      seen.add(c.id);
      const entry = source.scene.connection(c.id);
      const ghost =
        entry &&
        include(entry) &&
        ghostConnection(
          entry,
          changed,
          source,
          ghostPins(entry, changed, source),
          groups,
        );
      if (ghost) out.push(ghost);
    }
  }
  return out;
}

/**
 * `entry` re-routed through `route`, ends unchanged: the routing a route editor asks for
 * when it checks which constraints change nothing (D12).
 */
export function rerouteEntry(
  entry: ConnectionEntry,
  route: readonly RouteConstraint[],
  source: GhostSource,
): ConnectionEntry | undefined {
  return ghostConnection(entry, new Map(), source, route);
}

/** A connection re-routed through tentative constraints, ends unchanged. */
export function ghostWithRoute(
  id: ConnectionId,
  route: readonly RouteConstraint[],
  source: GhostSource,
): ConnectionEntry | undefined {
  const entry = source.scene.connection(id);
  return entry && ghostConnection(entry, new Map(), source, route);
}
