/**
 * Scene layer painting.
 *
 * Per frame: paint the group frames that meet the visible world rectangle, then ask the
 * geometry scene for items whose painted bounds meet it (already in paint order) and
 * paint them by z-layer in the configured order, so frames lie beneath everything else. When
 * ports directly follow nodes in that order, as by default, each node is painted with its own
 * ports, so it covers the ports of the nodes beneath it. Each
 * node gets one composed matrix (device . viewport . node) set once; connections and port
 * glyphs paint in world space. Painters come from the registries and can be swapped
 * independently of geometry. At the `overview` detail level nodes and connections are
 * drawn in style batches by `overview-painter.ts` instead (D3).
 *
 * Painters are app code and may throw. Every painter call is isolated: the saved state
 * is always restored, the error goes to `fault`, and the rest of the layer still paints.
 */

import {
  type ConnectionEntry,
  type CreationPlaceholder,
  compose,
  type GeometryScene,
  type GraphReader,
  type NodeEntry,
  type Rect,
  type SceneItemKind,
  transformRect,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import type { AssetService } from "../assets/asset-service.js";
import type { DecorationCache } from "../decorations/decoration-cache.js";
import { type PaintFrame, setMatrix, sizeUnit } from "../primitives/frame.js";
import type { PainterRegistries } from "../registries/painters.js";
import type { RouteEditorRegistry } from "../registries/route-editor-registry.js";
import {
  resolveConnectionStyle,
  resolveNodeStyle,
} from "../theme/resolve-style.js";
import { createJointPainter, splitCollapsed } from "./collapsed-wire.js";
import {
  type DecorationPass,
  type DecorationPassDeps,
  decoratedArea,
  decorationPass,
} from "./decoration-pass.js";
import {
  drawConnectionFault,
  drawConnectionSelection,
  drawNodeFault,
  drawNodeSelection,
} from "./decorations.js";
import { paintGroupFrames } from "./group-layer.js";
import {
  type DetailPolicy,
  decorationShown,
  detailPolicy,
  portsVisible,
} from "./level-of-detail.js";
import { drawNodePadlock, type PadlockScale } from "./node-padlock.js";
import {
  paintOverviewConnections,
  paintOverviewNodes,
} from "./overview-painter.js";
import type { PainterFaults, PaintFault } from "./painter-faults.js";
import { createPortPainter } from "./port-layer.js";
import { drawRouteGrips } from "./route-grips.js";

/** Outcome reported for a path built before routes carried one. */
const UNCHECKED_ROUTE = { status: "complete", clearOf: "nothing" } as const;

/** View-local state the tools will own; this change only reads it. */
export interface ItemState {
  isSelected(id: string): boolean;
  isHovered(id: string): boolean;
  /**
   * Entities the scene layer skips (moved nodes while a drag preview draws them on the
   * interaction layer, D6). Omitted means nothing is hidden.
   */
  isHidden?(id: string): boolean;
  /**
   * Whether an edit of the entity still awaits an external authority's answer. Painters
   * receive it as `unconfirmed`; the library draws nothing for it. Omitted: none is.
   */
  isUnconfirmed?(id: string): boolean;
  /**
   * Whether a selected node stays in place because the current drag cannot move it.
   * Painters receive it as `blocked`; the scene layer draws a padlock inside the node.
   * Omitted: none is.
   */
  isBlocked?(id: string): boolean;
  /**
   * Whether the entity's text is being edited in place: a group title in the view's field or
   * in an editor of the app's. Group painters receive it as `editing`; the default one then
   * leaves the title out, so only the field shows it. Omitted: none is.
   */
  isEditing?(id: string): boolean;
  /**
   * Nodes a delegated creation will add once the backend has named them. Not in the scene;
   * interaction painters receive them and the library draws nothing. Omitted: none.
   */
  placeholders?(): readonly CreationPlaceholder[];
}

export const EMPTY_ITEM_STATE: ItemState = deepFreeze({
  isSelected: () => false,
  isHovered: () => false,
});

export interface SceneLayerDeps {
  readonly reader: GraphReader;
  readonly scene: GeometryScene;
  readonly painters: PainterRegistries;
  /** Must match the `zOrder` the scene was created with. */
  readonly zOrder: readonly SceneItemKind[];
  readonly state: ItemState;
  readonly assets: AssetService;
  /** Selected connections of a kind with an editor get grips; omitted: none. */
  readonly routeEditors?: Pick<RouteEditorRegistry, "get">;
  /** A painter threw; omitted: the error is rethrown outside the frame. */
  readonly fault?: PaintFault;
  /**
   * Painters that already threw for an entity; the scene layer does not call them again for
   * it and draws an error state instead. Omitted: a painter that throws is called on every
   * frame.
   */
  readonly faults?: PainterFaults;
  /**
   * Node body bounds in local space per scene entry (entries are replaced when a node
   * changes), so an unchanged node costs no rectangle per frame. Omitted: computed.
   */
  readonly localBounds?: WeakMap<NodeEntry, Rect<"local">>;
  /** The view's decorations; omitted: none are drawn. */
  readonly decorations?: DecorationCache;
}

function decorationDeps(deps: SceneLayerDeps): DecorationPassDeps {
  return {
    painters: deps.painters.decorations,
    ...(deps.decorations ? { decorations: deps.decorations } : {}),
    ...(deps.fault ? { fault: deps.fault } : {}),
  };
}

function boundsOf(deps: SceneLayerDeps, e: NodeEntry): Rect<"local"> {
  const cached = deps.localBounds?.get(e);
  if (cached) return cached;
  const bounds = transformRect(e.toLocal, e.bodyBounds);
  deps.localBounds?.set(e, bounds);
  return bounds;
}

export interface ScenePaintStats {
  readonly nodes: number;
  readonly connections: number;
  /** Group frames painted. */
  readonly groups: number;
}

export const DEFAULT_Z_ORDER: readonly SceneItemKind[] = deepFreeze([
  "connection",
  "node",
  "port",
]);

function paintConnections(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  list: readonly ConnectionEntry[],
  detail: DetailPolicy,
  unit: number,
  decorate: DecorationPass | undefined,
): void {
  const fault = deps.fault ?? rethrowLater;
  setMatrix(ctx, frame.worldToDevice);
  for (const e of list) {
    if (!e.path) continue;
    const selected = deps.state.isSelected(e.id);
    const unconfirmed = deps.state.isUnconfirmed?.(e.id) === true;
    const painter = deps.painters.connections.get(e.record.kind);
    let broken = deps.faults?.has(e, painter, frame.theme) === true;
    ctx.save();
    try {
      if (selected) drawConnectionSelection(ctx, e.path, frame.theme, unit);
      if (!broken) {
        painter.paint(ctx, {
          connection: e.record,
          path: e.path,
          route: e.route ?? UNCHECKED_ROUTE,
          style: resolveConnectionStyle(frame.theme, e.record),
          detail,
          unit,
          selected,
          unconfirmed,
        });
      }
    } catch (error) {
      fault(error, e.id);
      deps.faults?.add(e, painter, frame.theme);
      broken = true;
    } finally {
      ctx.restore();
    }
    if (broken) {
      ctx.save();
      drawConnectionFault(ctx, e.path, frame.theme, unit);
      ctx.restore();
    }
    decorate?.connection(ctx, e, resolveConnectionStyle(frame.theme, e.record));
    if (selected) {
      const editor = deps.routeEditors?.get(e.record.kind);
      if (editor)
        drawRouteGrips(ctx, e, editor, frame.theme, unit, frame.viewport.zoom);
    }
  }
}

function paintNodes(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  list: readonly NodeEntry[],
  detail: DetailPolicy,
  unit: number,
  padlock: PadlockScale,
  decorate: DecorationPass | undefined,
  /** Called once each node is fully drawn, to paint what belongs on top of it. */
  after?: (e: NodeEntry) => void,
): void {
  // Node space has unit scale, so device pixels per local unit is zoom * dpr.
  const assets = deps.assets.drawer(ctx, frame.viewport.zoom * frame.dpr);
  const fault = deps.fault ?? rethrowLater;
  for (const e of list) {
    const bounds = boundsOf(deps, e);
    const painter = deps.painters.nodes.get(e.record.type);
    let broken = deps.faults?.has(e, painter, frame.theme) === true;
    const selected = deps.state.isSelected(e.id);
    const blocked = deps.state.isBlocked?.(e.id) === true;
    const matrix = compose(frame.worldToDevice, e.toWorld);
    ctx.save();
    try {
      setMatrix(ctx, matrix);
      if (!broken) {
        painter.paint(ctx, {
          node: e.record,
          bounds,
          style: resolveNodeStyle(frame.theme, e.record),
          detail,
          unit,
          assets,
          state: {
            selected,
            hovered: deps.state.isHovered(e.id),
            unconfirmed: deps.state.isUnconfirmed?.(e.id) === true,
            blocked,
          },
        });
      }
    } catch (error) {
      fault(error, e.id);
      deps.faults?.add(e, painter, frame.theme);
      broken = true;
    } finally {
      ctx.restore();
    }
    // Always drawn, whatever the painter or detail level did. Most nodes have none of it, and
    // for them the canvas state is not saved a second time.
    const decorated = decorate?.nodeHas(e) === true;
    if (broken || decorated || selected || blocked) {
      ctx.save();
      setMatrix(ctx, matrix);
      if (broken) drawNodeFault(ctx, bounds, frame.theme, unit);
      if (decorated)
        decorate?.node(ctx, e, bounds, resolveNodeStyle(frame.theme, e.record));
      if (selected) drawNodeSelection(ctx, bounds, frame.theme, unit);
      if (blocked) drawNodePadlock(ctx, bounds, frame.theme, padlock);
      ctx.restore();
    }
    after?.(e);
  }
}

/** Paint pre-resolved entries by z-layer. Shared by the scene and move previews. */
export function paintEntries(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  nodes: readonly NodeEntry[],
  connections: readonly ConnectionEntry[],
  /** Painted right after the connections and beneath the nodes: the group legends. */
  overConnections?: () => void,
): void {
  const zoom = frame.viewport.zoom;
  const detail = detailPolicy(zoom, frame.theme);
  const unit = sizeUnit(frame.theme, zoom);
  // Overview draws nodes and connections in style batches, without painters (D3).
  const overview = detail.level === "overview";
  // The node padlock takes the group frame padlock's size, so the two never differ.
  const padlock: PadlockScale = {
    px: 1 / zoom,
    lockSizePx: deps.scene.groupMetrics.lockSizePx,
  };
  // Hidden when zoomed out; picking skips them below the same zoom.
  // A threshold under the overview zoom (such as 0) keeps them at overview too.
  const ports = portsVisible(zoom, frame.theme);
  // Overview nodes are drawn in batches, so their ports stay a layer of their own.
  const perNode = !overview && ports && deps.scene.nodesCoverPorts;
  const portPainter = createPortPainter(ctx, deps, frame, detail, unit);
  // A connection whose ends coincide is a mark on its ports, never a wire.
  const { wires, joined } = splitCollapsed(connections);
  const joints = createJointPainter(ctx, frame, joined, {
    nodes,
    nodeOf: (id) => deps.scene.node(id),
    perNode,
    isSelected: deps.state.isSelected,
    reader: deps.reader,
    ports: ports ? portPainter : undefined,
    unit,
  });
  const decorate = decorationPass(decorationDeps(deps), frame, (like) =>
    decorationShown(like, detail, ports),
  );
  for (const layer of deps.zOrder) {
    switch (layer) {
      case "connection":
        if (overview)
          paintOverviewConnections(
            ctx,
            frame,
            wires,
            deps.state,
            unit,
            decorate && {
              has: decorate.connectionHas,
              draw: (e, style) => decorate.connection(ctx, e, style),
            },
          );
        else paintConnections(ctx, deps, frame, wires, detail, unit, decorate);
        overConnections?.();
        break;
      case "node":
        if (overview)
          paintOverviewNodes(
            ctx,
            frame,
            nodes,
            deps.state,
            unit,
            padlock,
            (type) => deps.painters.nodes.get(type).overviewColor === "icon",
            decorate && {
              has: decorate.nodeHas,
              draw: (e, bounds, style) => decorate.node(ctx, e, bounds, style),
            },
          );
        else
          paintNodes(
            ctx,
            deps,
            frame,
            nodes,
            detail,
            unit,
            padlock,
            decorate,
            perNode
              ? (e) => {
                  portPainter.ofNode(e);
                  joints?.afterNode(e);
                }
              : undefined,
          );
        break;
      case "port":
        if (ports && !perNode) for (const e of nodes) portPainter.ofNode(e);
        break;
    }
  }
  joints?.rest();
}

export function paintScene(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
): ScenePaintStats {
  const nodes: NodeEntry[] = [];
  const connections: ConnectionEntry[] = [];
  const hidden = deps.state.isHidden;
  const groups = deps.scene
    .groups(frame.visibleWorld)
    .filter((g) => !hidden?.(g.id));
  const groupDeps = {
    painter: deps.painters.group.get(),
    metrics: deps.scene.groupMetrics,
    state: deps.state,
    ...(deps.fault ? { fault: deps.fault } : {}),
  };
  paintGroupFrames(ctx, groupDeps, frame, groups);
  // Entities just outside the view whose decorations reach into it are drawn too.
  const query = decoratedArea(decorationDeps(deps), frame);
  for (const item of deps.scene.queryRect(query, "painted")) {
    if (hidden?.(item.id)) continue;
    if (item.kind === "node") {
      const e = deps.scene.node(item.id);
      if (e) nodes.push(e);
    } else {
      const e = deps.scene.connection(item.id);
      if (e) connections.push(e);
    }
  }
  paintEntries(ctx, deps, frame, nodes, connections, () =>
    paintGroupFrames(ctx, groupDeps, frame, groups, "legend"),
  );
  return {
    nodes: nodes.length,
    connections: connections.length,
    groups: groups.length,
  };
}
