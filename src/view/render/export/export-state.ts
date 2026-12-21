/**
 * What an export draws and where (D3): a picture of the document, not of the session.
 *
 * The item state reports no selection, hover, pending edits, padlocks or title being edited.
 * For a selection it hides everything except the selected nodes, groups and connections and
 * the connections whose two ends are both on selected nodes. Entities the app's own item state
 * hides stay hidden; the view's drag previews hide nothing here, so a node being dragged is
 * drawn where the document has it.
 */
import {
  type ConnectionId,
  type GeometryScene,
  type GraphReader,
  type GroupId,
  type NodeId,
  type Rect,
  unionRects,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import type { ItemState } from "../paint/scene-layer.js";

/** The IDs of a selection, by kind. */
export interface SelectedIds {
  nodeIds(): readonly NodeId[];
  connectionIds(): readonly ConnectionId[];
  groupIds(): readonly GroupId[];
}

const NOTHING = (): boolean => false;

/**
 * The item state of an export. `shown` limits it to those IDs (a selection); `appHidden` is the
 * app's own hidden entities.
 */
export function exportItemState(
  shown?: ReadonlySet<string>,
  appHidden?: (id: string) => boolean,
): ItemState {
  const hidden = (id: string): boolean =>
    (shown !== undefined && !shown.has(id)) || appHidden?.(id) === true;
  return deepFreeze({
    isSelected: NOTHING,
    isHovered: NOTHING,
    isHidden: hidden,
  });
}

/**
 * The entities an export of the selection shows: what is selected, plus the connections
 * whose two ends are both on selected nodes.
 */
export function selectionShown(
  selection: SelectedIds,
  reader: GraphReader,
): Set<string> {
  const nodes = new Set<string>(selection.nodeIds());
  const shown = new Set<string>([
    ...nodes,
    ...selection.connectionIds(),
    ...selection.groupIds(),
  ]);
  if (nodes.size > 1) {
    for (const c of reader.connections()) {
      if (nodes.has(c.ends[0].node) && nodes.has(c.ends[1].node))
        shown.add(c.id);
    }
  }
  return shown;
}

/**
 * The tight bounds of what an export draws: painted node and connection bounds and group
 * frames with their titles, of the entities `hidden` lets through. Undefined when nothing is
 * drawn. Entities come in document order, so the result never depends on map order.
 */
export function drawnBounds(
  reader: GraphReader,
  scene: GeometryScene,
  hidden: (id: string) => boolean,
): Rect<"world"> | undefined {
  let bounds: Rect<"world"> | undefined;
  const add = (r: Rect<"world"> | undefined): void => {
    if (r) bounds = bounds ? unionRects(bounds, r) : r;
  };
  for (const n of reader.nodes()) {
    if (!hidden(n.id)) add(scene.node(n.id)?.paintedBounds);
  }
  for (const c of reader.connections()) {
    if (!hidden(c.id)) add(scene.connection(c.id)?.paintedBounds);
  }
  for (const g of scene.groups()) {
    if (hidden(g.id)) continue;
    add(g.frame);
    add(g.titleStrip);
  }
  return bounds;
}
