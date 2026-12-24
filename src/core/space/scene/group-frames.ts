/**
 * Group frames of the geometry scene.
 *
 * One entry per group, derived from the extent of its member nodes (the body and a label under
 * it) and the paths of
 * the connections between them, so a wire inside the group stays inside its frame. Groups are few
 * compared with nodes, so they are kept in a plain map and scanned in document order
 * instead of going into the spatial index.
 */
import type { ConnectionId, GroupId, NodeId } from "../../base/ids/ids.js";
import type { GraphReader } from "../../data/model/reader.js";
import type {
  ConnectionRecord,
  GroupRecord,
} from "../../data/model/records.js";
import {
  type GroupFrameMetrics,
  type GroupFramePart,
  groupFrame,
  groupFramePartAt,
  groupPaintedBounds,
  groupTitleStrip,
} from "../geometry/group-frame.js";
import { type PathGeometry, pathBounds } from "../geometry/path-geometry.js";
import { rectsIntersect } from "../geometry/rect.js";
import type { Point, Rect } from "../geometry/spaces.js";
import type { ConnectionEntry, NodeEntry } from "./scene-entries.js";

type W = "world";

export interface GroupEntry {
  readonly id: GroupId;
  readonly record: GroupRecord;
  /** Insertion sequence; document order of groups. */
  readonly seq: number;
  /** Members that have a node entry, in node insertion order. */
  readonly members: readonly NodeId[];
  readonly frame: Rect<W>;
  readonly titleStrip: Rect<W>;
}

export interface GroupHit {
  readonly groupId: GroupId;
  readonly part: GroupFramePart;
}

export interface GroupFrames {
  get(id: GroupId): GroupEntry | undefined;
  /** Every group that has a frame, in document order. */
  list(): readonly GroupEntry[];
  /** Rebuild one group from the reader; drops it when it is gone or has no frame. */
  set(id: GroupId): void;
  clear(): void;
  /** Groups whose painted frame (with the title strip) intersects `rect`, in document order. */
  inRect(rect: Rect<W>): GroupEntry[];
  /** Frames under `point`, topmost (last in document order) first. */
  /** `icons`: whether the pin and padlock boxes are targets. */
  hitsAt(
    point: Point<W>,
    zoom: number,
    tolerance: number,
    icons: boolean,
  ): GroupHit[];
  /** Entries computed since creation. */
  rebuilds(): number;
}

/** Where `membersFrame` reads the members and the wires between them. */
export interface GroupMembersSource {
  node(id: NodeId): NodeEntry | undefined;
  connectionsOfNode(id: NodeId): readonly ConnectionRecord[];
  path(id: ConnectionId): PathGeometry | undefined;
}

/**
 * The frame around `members`: each member's extent (its body and the label under it) and
 * the path of every wire between two of them, so a title or a wire inside the group stays
 * inside its frame. The scene and every preview of a group build their frames with this one
 * function, so a frame looks the same while dragged and after the drop. `pending` are wires
 * the model does not hold yet, such as those a drag is about to make; like the model's own,
 * only those between two members count.
 */
export function membersFrame(
  members: readonly NodeId[],
  source: GroupMembersSource,
  metrics: GroupFrameMetrics,
  pending: readonly ConnectionRecord[] = [],
): Rect<W> | undefined {
  const inside = new Set<NodeId>(members);
  const bounds: Rect<W>[] = [];
  const addWire = (c: ConnectionRecord): void => {
    const path = source.path(c.id);
    if (path) bounds.push(pathBounds(path));
  };
  for (const id of members) {
    const entry = source.node(id);
    if (!entry) continue;
    bounds.push(entry.extentBounds);
    // Each wire between two members once: from its first end.
    for (const c of source.connectionsOfNode(id)) {
      const [a, b] = c.ends;
      if (a.node === id && inside.has(b.node)) addWire(c);
    }
  }
  for (const c of pending)
    if (c.ends.every((end) => inside.has(end.node))) addWire(c);
  return groupFrame(bounds, metrics);
}

export function createGroupFrames(
  reader: GraphReader,
  node: (id: NodeId) => NodeEntry | undefined,
  metrics: GroupFrameMetrics,
  connection: (id: ConnectionId) => ConnectionEntry | undefined = () =>
    undefined,
): GroupFrames {
  const entries = new Map<GroupId, GroupEntry>();
  let ordered: readonly GroupEntry[] | undefined;
  let rebuilds = 0;

  const list = (): readonly GroupEntry[] => {
    ordered ??= [...entries.values()].sort((a, b) => a.seq - b.seq);
    return ordered;
  };

  return {
    get: (id) => entries.get(id),
    list,
    set(id) {
      ordered = undefined;
      const record = reader.getGroup(id);
      if (!record) {
        entries.delete(id);
        return;
      }
      rebuilds++;
      const all = reader.groupMembers(id).map((m) => m.id);
      const members = all.filter((m) => node(m) !== undefined);
      const frame = membersFrame(
        all,
        {
          node,
          connectionsOfNode: (n) => reader.connectionsOfNode(n),
          path: (c) => connection(c)?.path,
        },
        metrics,
      );
      if (!frame) {
        entries.delete(id);
        return;
      }
      entries.set(id, {
        id,
        record,
        seq: reader.seqOf(id) ?? 0,
        members,
        frame,
        titleStrip: groupTitleStrip(frame, metrics),
      });
    },
    clear() {
      entries.clear();
      ordered = undefined;
    },
    inRect: (rect) =>
      list().filter((e) =>
        rectsIntersect(groupPaintedBounds(e.frame, metrics), rect),
      ),
    hitsAt(point, zoom, tolerance, icons) {
      const hits: GroupHit[] = [];
      const all = list();
      for (let i = all.length - 1; i >= 0; i--) {
        const entry = all[i] as GroupEntry;
        const part = groupFramePartAt(
          entry.frame,
          metrics,
          point,
          zoom,
          tolerance,
          icons,
        );
        if (part) hits.push({ groupId: entry.id, part });
      }
      return hits;
    },
    rebuilds: () => rebuilds,
  };
}
