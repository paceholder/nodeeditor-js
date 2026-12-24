/**
 * Headless geometry scene.
 *
 * A derived cache over a graph model: per-node transform, world bounds and anchors,
 * per-connection path geometry routed per connection kind, and one spatial index keyed `n:<id>` per node and
 * `c:<id>#<i>` per connection piece, plus one frame per group. It is never authoritative. `change` events update only the touched nodes and their incident
 * connections; `reset` and `rebuild()` recompute everything.
 */

import type { ConnectionId, GroupId, NodeId } from "../../base/ids/ids.js";
import type { GraphReader } from "../../data/model/reader.js";
import type { NodeRecord } from "../../data/model/records.js";
import type { EventHub } from "../../edit/events/event-hub.js";
import type { ChangeEvent } from "../../edit/events/types.js";
import {
  createGeometryRegistry,
  type GeometryRegistry,
} from "../geometry/geometry-registry.js";
import {
  DEFAULT_GROUP_FRAME_METRICS,
  type GroupFrameMetrics,
  groupPaintedBounds,
} from "../geometry/group-frame.js";
import { unionRects } from "../geometry/rect.js";
import type { Point, Rect } from "../geometry/spaces.js";
import {
  createRouterRegistry,
  type RouterRegistry,
} from "../routing/router-registry.js";
import { createAabbTree } from "../spatial-index/aabb-tree.js";
import type { SpatialIndex } from "../spatial-index/spatial-index.js";
import { createGroupFrames, type GroupEntry } from "./group-frames.js";
import {
  DEFAULT_TOLERANCE_PX,
  type HitCandidate,
  type HitKind,
  type PickOptions,
  pickAt,
} from "./picking.js";
import {
  isAbove,
  nodeCovers,
  portsFollowNodes,
  type Raised,
} from "./port-cover.js";
import {
  buildConnectionEntry,
  buildNodeEntry,
  type ConnectionEntry,
  type NodeEntry,
} from "./scene-entries.js";
import { createSceneIndex } from "./scene-index.js";
import { createSceneQuery, raise, type SceneItem } from "./scene-query.js";
import {
  applyChange,
  applyRouteChange,
  leavesGroup,
  type SceneOps,
} from "./scene-update.js";

export type SceneItemKind = "connection" | "node" | "port";

export type { SceneItem } from "./scene-query.js";

export interface SceneStats {
  /** Node entries computed since creation. */
  readonly nodeRebuilds: number;
  /** Connection paths computed since creation. */
  readonly connectionRebuilds: number;
  /** Group frames computed since creation. */
  readonly groupRebuilds: number;
  /** Calls made to the spatial index (insert, update, remove). */
  readonly indexWrites: number;
}

/** A hypothetical placement and size for `GeometryScene.project`. */
export type NodePlacementChange = Partial<
  Pick<NodeRecord, "position" | "size" | "rotation" | "mirrored">
>;

export interface GeometryScene {
  node(id: NodeId): NodeEntry | undefined;
  /**
   * The entry the scene would build for node `id` with `change` applied, through the
   * registered geometry, without touching the index or the cache. For previews
   * such as a resize; `undefined` for an unknown node or an invalid placement.
   */
  project(id: NodeId, change: NodePlacementChange): NodeEntry | undefined;
  connection(id: ConnectionId): ConnectionEntry | undefined;
  /** The frame entry of a group; undefined when the group is unknown or has no frame. */
  group(id: GroupId): GroupEntry | undefined;
  /** Group entries in document order; with `rect`, only frames intersecting it. */
  groups(rect?: Rect<"world">): readonly GroupEntry[];
  /**
   * Whether each node hides the ports of the nodes beneath it: true when ports directly
   * follow nodes in the layer order, as by default. A painter follows it.
   */
  readonly nodesCoverPorts: boolean;
  /**
   * Whether a node painted above `owner` covers a port of `owner` anchored at `point`.
   * Nodes in `ignore`, such as ones being dragged away, cover nothing.
   */
  portCovered(
    owner: NodeId,
    point: Point<"world">,
    ignore?: ReadonlySet<NodeId>,
  ): boolean;
  /** Padding, title strip and lock target sizes the frames are built with. */
  readonly groupMetrics: GroupFrameMetrics;
  /**
   * Culling query: items whose painted (default) or hit bounds intersect `rect`, in paint
   * order (bottom first) so a painter can iterate directly. A connection also
   * needs one of its margin-grown piece boxes to intersect, so a curve whose overall box
   * touches `rect` but whose stroke stays outside is not returned.
   */
  queryRect(rect: Rect<"world">, bounds?: "painted" | "hit"): SceneItem[];
  /** Ordered candidates under `point`, topmost first; group frames come last. */
  pick(point: Point<"world">, options: PickOptions): HitCandidate[];
  stats(): SceneStats;
  /**
   * A box holding every node, connection piece and group frame, undefined when the scene is
   * empty. It is the index's lazily kept union, so it may be a little larger than the tight
   * one (by the index margin), never smaller; it costs no pass over the entries unless a
   * removal touched the box's edge.
   */
  contentBounds(): Rect<"world"> | undefined;
  /**
   * A view of this same scene that raises nodes by `raised` (selected ones, say) instead of
   * by the scene's own option. It shares every cached entry and the spatial index, so views
   * of one model with their own selections can use one scene. `rebuild`, `stats` and
   * `dispose` act on the shared scene: the owner of the scene disposes it once.
   */
  withRaised(raised: ((node: NodeId) => boolean) | undefined): GeometryScene;
  /** Recompute everything from the reader. */
  rebuild(): void;
  /** Stop listening to the model. */
  dispose(): void;
}

export interface GeometrySceneOptions {
  readonly registry?: GeometryRegistry;
  /** Swappable spatial index. Defaults to an AABB tree. */
  readonly index?: SpatialIndex<string>;
  /** Router per connection kind. Default: a registry with Bezier for all. */
  readonly routers?: RouterRegistry;
  /**
   * Stroke margin added to path bounds, world units. Default 8. Decorations need none: the
   * view grows its culling rectangle by their reach.
   */
  readonly connectionMargin?: number;
  /** Paint layers bottom to top. Default `connection, node, port`. */
  readonly zOrder?: readonly SceneItemKind[];
  /**
   * Nodes drawn above all others, such as selected ones, keeping their order among
   * themselves. Asked on every query and pick, so it may change at any time; nothing is
   * stored. Omitted: none.
   */
  readonly raised?: (node: NodeId) => boolean;
  /** Group frame sizes; missing fields take `DEFAULT_GROUP_FRAME_METRICS`. */
  readonly groupFrame?: Partial<GroupFrameMetrics>;
}

export interface SceneSource {
  readonly reader: GraphReader;
  readonly on: EventHub["on"];
}

const DEFAULT_LAYERS: readonly SceneItemKind[] = ["connection", "node", "port"];

export function createGeometryScene(
  source: SceneSource,
  options: GeometrySceneOptions = {},
): GeometryScene {
  const { reader } = source;
  const registry = options.registry ?? createGeometryRegistry();
  const index = createSceneIndex(options.index ?? createAabbTree<string>());
  const layers = options.zOrder ?? DEFAULT_LAYERS;
  const defaultRaised: Raised | undefined = options.raised;
  const margin = options.connectionMargin ?? 8;
  const routers = options.routers ?? createRouterRegistry();
  const nodes = new Map<NodeId, NodeEntry>();
  const connections = new Map<ConnectionId, ConnectionEntry>();
  let maxCapture = 0;
  const stats = { nodeRebuilds: 0, connectionRebuilds: 0 };
  const groupMetrics = {
    ...DEFAULT_GROUP_FRAME_METRICS,
    ...options.groupFrame,
  };
  const groups = createGroupFrames(
    reader,
    (id) => nodes.get(id),
    groupMetrics,
    (id) => connections.get(id),
  );

  const ops: SceneOps = {
    reader,
    setNode(id) {
      const record = reader.getNode(id);
      if (!record) return false;
      const geometry = registry.get(record.type);
      const entry = buildNodeEntry(
        { node: record, ports: reader.portsOf(id) },
        reader.seqOf(id) ?? 0,
        geometry,
      );
      stats.nodeRebuilds++;
      if (!entry) {
        ops.removeNode(id);
        return true;
      }
      nodes.set(id, entry);
      for (const a of entry.anchors)
        maxCapture = Math.max(maxCapture, a.captureRadiusPx);
      index.putNode(entry);
      return true;
    },
    refreshNodeRecord(id) {
      const entry = nodes.get(id);
      const record = reader.getNode(id);
      if (!entry || !record) return;
      const refreshed = { ...entry, record };
      nodes.set(id, refreshed);
      index.refreshNode(refreshed);
    },
    removeNode(id) {
      if (nodes.delete(id)) index.removeNode(id);
    },
    setConnection(id) {
      const record = reader.getConnection(id);
      if (!record) return false;
      const entry = buildConnectionEntry(
        record,
        reader.seqOf(id) ?? 0,
        (n) => nodes.get(n),
        routers.get(record.kind),
        margin,
        (g) => groups.get(g)?.frame,
      );
      stats.connectionRebuilds++;
      index.putConnection(entry, connections.get(id));
      connections.set(id, entry);
      return true;
    },
    removeConnection(id) {
      const entry = connections.get(id);
      if (!entry) return;
      connections.delete(id);
      index.removeConnection(entry);
    },
    setGroup: (id) => groups.set(id),
    connectionsOfKind(kind) {
      return reader
        .connections()
        .filter((c) => c.kind === kind && connections.has(c.id))
        .map((c) => c.id);
    },
    contentDependencies(id) {
      const record = reader.getNode(id);
      return (record && registry.get(record.type).dependsOn) ?? [];
    },
    nodesOfType(type) {
      return [...nodes.values()]
        .filter((e) => e.record.type === type)
        .map((e) => e.id);
    },
  };

  function rebuild(): void {
    nodes.clear();
    connections.clear();
    index.clear();
    groups.clear();
    maxCapture = 0;
    for (const n of reader.nodes()) ops.setNode(n.id);
    // Wires inside a group or outside every group first, then the frames that hold them,
    // then the wires that leave a frame.
    const leaving = reader.connections().filter((c) => leavesGroup(reader, c));
    for (const c of reader.connections())
      if (!leavesGroup(reader, c)) ops.setConnection(c.id);
    for (const g of reader.groups()) groups.set(g.id);
    for (const c of leaving) ops.setConnection(c.id);
  }
  rebuild();

  const unsubscribers = [
    source.on("change", (e: ChangeEvent) => applyChange(ops, e)),
    source.on("reset", rebuild),
    registry.onChange((type) => {
      const affected = ops.nodesOfType(type);
      applyChange(ops, undefined, affected);
    }),
    routers.onChange((kind) => applyRouteChange(ops, kind)),
  ];

  const layerRank = (kind: "node" | "connection"): number => {
    const i = layers.indexOf(kind);
    return i < 0 ? layers.length : i;
  };
  const query = createSceneQuery(
    index,
    layerRank("node"),
    layerRank("connection"),
  );

  const pickOrder: readonly HitKind[] = [...layers].reverse();
  const nodesCoverPorts = portsFollowNodes(layers);

  const build = (raised: Raised | undefined): GeometryScene => ({
    node: (id) => nodes.get(id),
    connection: (id) => connections.get(id),
    group: (id) => groups.get(id),
    groups: (rect) => (rect ? groups.inRect(rect) : groups.list()),
    groupMetrics,
    nodesCoverPorts,
    portCovered(owner, point, ignore) {
      const own = nodes.get(owner);
      if (!own || !nodesCoverPorts) return false;
      const at = { x: point.x, y: point.y, w: 0, h: 0 } as Rect<"world">;
      return query.queryRect(at, "hit").some((item) => {
        if (item.kind !== "node" || ignore?.has(item.id)) return false;
        const over = nodes.get(item.id);
        return !!over && isAbove(over, own, raised) && nodeCovers(over, point);
      });
    },
    project(id, change) {
      const record = reader.getNode(id);
      if (!record) return undefined;
      return buildNodeEntry(
        { node: { ...record, ...change }, ports: reader.portsOf(id) },
        reader.seqOf(id) ?? 0,
        registry.get(record.type),
      );
    },
    queryRect(rect, bounds = "painted") {
      const items = query.queryRect(rect, bounds);
      return raised ? raise(items, raised) : items;
    },
    pick(point, o) {
      const hits = pickAt(
        {
          index: index.spatial,
          lookup: index.lookup,
          maxCaptureRadiusPx: () => maxCapture,
          defaultOrder: pickOrder,
          nodesCoverPorts,
          raised,
        },
        point,
        o,
      );
      if (o.groups === false || !(o.zoom > 0)) return hits;
      const tolerance = (o.tolerancePx ?? DEFAULT_TOLERANCE_PX) / o.zoom;
      const icons = o.groupIcons !== false;
      for (const hit of groups.hitsAt(point, o.zoom, tolerance, icons))
        hits.push({ kind: "group", ...hit });
      return hits;
    },
    contentBounds() {
      let box = index.extent();
      // The title strip pokes above the frame by half its height.
      for (const g of groups.list()) {
        const painted = groupPaintedBounds(g.frame, groupMetrics);
        box = box ? unionRects(box, painted) : painted;
      }
      return box;
    },
    stats: () => ({
      ...stats,
      groupRebuilds: groups.rebuilds(),
      indexWrites: index.writes(),
    }),
    rebuild,
    dispose() {
      for (const off of unsubscribers) off();
    },
    withRaised: (r) => build(r),
  });
  return build(defaultRaised);
}
