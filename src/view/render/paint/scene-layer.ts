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
  rect,
  type SceneLayer,
  transformRect,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import type { AssetService } from "../assets/asset-service.js";
import type { DecorationCache } from "../decorations/decoration-cache.js";
import type {
  DecorationDetail,
  DecorationScale,
} from "../decorations/decoration-types.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import type { PainterRegistries } from "../registries/painters.js";
import type { RouteEditorRegistry } from "../registries/route-editor-registry.js";
import { createStyleLookup } from "../theme/resolve-style.js";
import {
  type DecorationLayerDeps,
  decorationReach,
  paintConnectionDecorations,
  paintNodeDecorations,
} from "./decoration-layer.js";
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
import type { PainterFaults } from "./painter-faults.js";
import { createPortPainter } from "./port-layer.js";
import { drawRouteGrips } from "./route-grips.js";

/** Outcome reported for a path built before routes carried one. */
const UNCHECKED_ROUTE = { status: "complete", clearOf: "nothing" } as const;

/** View-local state the tools will own; this change only reads it. */
export interface ViewState {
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
   * Nodes a delegated creation will add once the backend has named them. Not in the scene;
   * interaction painters receive them and the library draws nothing. Omitted: none.
   */
  placeholders?(): readonly CreationPlaceholder[];
}

export const EMPTY_VIEW_STATE: ViewState = deepFreeze({
  isSelected: () => false,
  isHovered: () => false,
});

export interface SceneLayerDeps {
  readonly reader: GraphReader;
  readonly scene: GeometryScene;
  readonly painters: PainterRegistries;
  /** Must match the `layerOrder` the scene was created with. */
  readonly zOrder: readonly SceneLayer[];
  readonly state: ViewState;
  readonly assets: AssetService;
  /** Selected connections of a kind with an editor get grips; omitted: none. */
  readonly routeEditors?: Pick<RouteEditorRegistry, "get">;
  /** A painter threw; omitted: the error is rethrown outside the frame. */
  readonly fault?: (error: unknown) => void;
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

/** What every entity's decorations need in one frame. */
interface DecorationFrame {
  readonly deps: DecorationLayerDeps;
  readonly scale: DecorationScale;
  readonly shown: (like: DecorationDetail) => boolean;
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

export const DEFAULT_Z_ORDER: readonly SceneLayer[] = deepFreeze([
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
  decorate: DecorationFrame | undefined,
): void {
  const fault = deps.fault ?? rethrowLater;
  const style = createStyleLookup(frame.theme);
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
          style: style(e.record.kind, e.id),
          detail,
          unit,
          selected,
          unconfirmed,
        });
      }
    } catch (error) {
      fault(error);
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
    if (decorate)
      paintConnectionDecorations(
        ctx,
        decorate.deps,
        e,
        style(e.record.kind, e.id),
        decorate.scale,
        decorate.shown,
      );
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
  decorate: DecorationFrame | undefined,
  /** Called once each node is fully drawn, to paint what belongs on top of it. */
  after?: (e: NodeEntry) => void,
): void {
  // Node space has unit scale, so device pixels per local unit is zoom * dpr.
  const assets = deps.assets.drawer(ctx, frame.viewport.zoom * frame.dpr);
  const fault = deps.fault ?? rethrowLater;
  const style = createStyleLookup(frame.theme);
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
          style: style(e.record.type, e.id),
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
      fault(error);
      deps.faults?.add(e, painter, frame.theme);
      broken = true;
    } finally {
      ctx.restore();
    }
    // Always drawn, whatever the painter or detail level did.
    ctx.save();
    setMatrix(ctx, matrix);
    if (broken) drawNodeFault(ctx, bounds, frame.theme, unit);
    if (decorate)
      paintNodeDecorations(
        ctx,
        decorate.deps,
        e,
        bounds,
        style(e.record.type, e.id),
        decorate.scale,
        decorate.shown,
      );
    if (selected) drawNodeSelection(ctx, bounds, frame.theme, unit);
    if (blocked) drawNodePadlock(ctx, bounds, frame.theme, padlock);
    ctx.restore();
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
  const unit = frame.theme.screenSpaceLines ? 1 / zoom : 1;
  // Overview draws nodes and connections in style batches, without painters (D3).
  const overview = detail.level === "overview";
  // The node padlock takes the group frame padlock's size, so the two never differ.
  const padlock: PadlockScale = {
    px: 1 / zoom,
    line: unit,
    lockSizePx: deps.scene.groupMetrics.lockSizePx,
  };
  // Hidden when zoomed out; picking skips them below the same zoom.
  // A threshold under the overview zoom (such as 0) keeps them at overview too.
  const ports = portsVisible(zoom, frame.theme);
  // Overview nodes are drawn in batches, so their ports stay a layer of their own.
  const perNode = !overview && ports && deps.scene.nodesCoverPorts;
  const paintPortsOf = createPortPainter(ctx, deps, frame, detail, unit);
  const decorate: DecorationFrame | undefined = deps.decorations
    ? {
        deps: {
          cache: deps.decorations,
          painters: deps.painters.decorations,
          ...(deps.fault ? { fault: deps.fault } : {}),
        },
        scale: { px: 1 / zoom, unit, theme: frame.theme },
        shown: (like) => decorationShown(like, detail, ports),
      }
    : undefined;
  for (const layer of deps.zOrder) {
    switch (layer) {
      case "connection":
        if (overview)
          paintOverviewConnections(
            ctx,
            frame,
            connections,
            deps.state,
            unit,
            decorate &&
              ((e, style) =>
                paintConnectionDecorations(
                  ctx,
                  decorate.deps,
                  e,
                  style,
                  decorate.scale,
                  decorate.shown,
                )),
          );
        else
          paintConnections(
            ctx,
            deps,
            frame,
            connections,
            detail,
            unit,
            decorate,
          );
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
            decorate &&
              ((e, bounds, style) =>
                paintNodeDecorations(
                  ctx,
                  decorate.deps,
                  e,
                  bounds,
                  style,
                  decorate.scale,
                  decorate.shown,
                )),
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
            perNode ? paintPortsOf : undefined,
          );
        break;
      case "port":
        if (ports && !perNode) for (const e of nodes) paintPortsOf(e);
        break;
    }
  }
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
  const zoom = frame.viewport.zoom;
  const reach = deps.decorations
    ? decorationReach(deps.painters.decorations, {
        px: 1 / zoom,
        unit: frame.theme.screenSpaceLines ? 1 / zoom : 1,
        theme: frame.theme,
      })
    : 0;
  const v = frame.visibleWorld;
  const query =
    reach > 0
      ? rect<"world">(
          v.x - reach,
          v.y - reach,
          v.w + 2 * reach,
          v.h + 2 * reach,
        )
      : v;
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
