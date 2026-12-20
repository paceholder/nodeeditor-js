/**
 * Groups and wires as a move preview shows them. The scene's order holds here too: the
 * wires are routed first without frames, the frames are built from the members' bodies and
 * the wires between them, and the wires that leave a group are routed again with the
 * frame they leave.
 */
import {
  type ConnectionEntry,
  type GroupId,
  groupFrame,
  type NodeEntry,
  type NodeId,
  pathBounds,
  type Rect,
} from "../../../../core/index.js";
import type { GroupFrameItem } from "../group-layer.js";
import {
  type GhostGroups,
  type GhostSource,
  ghostConnection,
  ghostConnections,
} from "./ghost-entries.js";
import type { GroupFramePreview } from "./preview-types.js";

type W = "world";

export interface PreviewGroups {
  readonly frames: readonly GroupFrameItem[];
  readonly connections: readonly ConnectionEntry[];
}

export function previewGroups(
  shown: readonly GroupFramePreview[],
  moved: ReadonlyMap<string, NodeEntry>,
  source: GhostSource & {
    readonly scene: GhostSource["scene"] & {
      readonly groupMetrics: Parameters<typeof groupFrame>[1];
    };
  },
  /** Wires between moved nodes and others that the model does not hold yet. */
  added: readonly ConnectionEntry[] = [],
): PreviewGroups {
  const shownIn = new Map<NodeId, GroupId>();
  for (const g of shown) for (const id of g.members) shownIn.set(id, g.group);
  const shownGroups = new Set(shown.map((g) => g.group));
  const groupOf = (node: NodeId): GroupId | undefined => {
    const listed = shownIn.get(node);
    if (listed !== undefined) return listed;
    const stored = source.scene.node(node)?.record.group;
    // A node not listed among the members of its shown group is leaving it.
    return stored !== undefined && shownGroups.has(stored) ? undefined : stored;
  };

  // 1. Every wire of a moved node, with no frame to leave yet.
  const route = (
    groups: GhostGroups,
    include: (c: ConnectionEntry) => boolean = () => true,
  ): ConnectionEntry[] => [
    ...ghostConnections(moved, source, groups, include),
    ...added.filter(include).flatMap((c) => {
      const ghost = ghostConnection(c, moved, source, [], groups);
      return ghost ? [ghost] : [];
    }),
  ];
  const plain = route({ groupOf, frameOf: () => undefined });
  const ghostOf = new Map(plain.map((c) => [c.id as string, c]));

  // 2. Frames around the members and the wires between them.
  const frames: GroupFrameItem[] = [];
  const frameOf = new Map<GroupId, Rect<W>>();
  for (const g of shown) {
    const members = new Set<string>(g.members);
    const bounds: Rect<W>[] = [];
    for (const id of g.members) {
      const e = moved.get(id) ?? source.scene.node(id);
      if (!e) continue;
      bounds.push(e.bodyBounds);
      for (const c of source.reader.connectionsOfNode(id)) {
        const [a, b] = c.ends;
        if (a.node !== id || !members.has(b.node)) continue;
        const path = (ghostOf.get(c.id) ?? source.scene.connection(c.id))?.path;
        if (path) bounds.push(pathBounds(path));
      }
    }
    for (const { id, record } of added) {
      const path = ghostOf.get(id)?.path;
      if (path && record.ends.every((e) => members.has(e.node)))
        bounds.push(pathBounds(path));
    }
    const rect = groupFrame(bounds, source.scene.groupMetrics);
    const record = source.reader.getGroup(g.group);
    if (!rect) continue;
    frameOf.set(g.group, rect);
    if (record) frames.push({ record, frame: rect, joinTarget: g.joining });
  }

  // 3. The wires that leave a group, again with the frame they leave.
  const groups: GhostGroups = {
    groupOf,
    frameOf: (g) => frameOf.get(g) ?? source.scene.group(g)?.frame,
  };
  const leaves = (c: ConnectionEntry): boolean => {
    const [a, b] = c.record.ends;
    return groupOf(a.node) !== groupOf(b.node);
  };
  const rerouted = new Map(route(groups, leaves).map((c) => [c.id, c]));
  const connections = plain.map((c) => rerouted.get(c.id) ?? c);
  return { frames, connections };
}
