/**
 * Scene layer painting.
 *
 * Per frame: paint the group frames that meet the visible world rectangle, then ask the
 * geometry scene for items whose painted bounds meet it (already in paint order) and
 * paint them by z-layer in the configured order, so frames lie beneath everything else. Each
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
  type SceneLayer,
  transformRect,
} from "../../../core/index.js";
import { deepFreeze } from "../../platform/deep-freeze.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import type { AssetService } from "../assets/asset-service.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import type { DiagnosticBadge } from "../registries/painter-types.js";
import type { PainterRegistries } from "../registries/painters.js";
import type { RouteEditorRegistry } from "../registries/route-editor-registry.js";
import { createStyleLookup } from "../theme/resolve-style.js";
import {
  diagnosticsOf,
  drawConnectionFault,
  drawConnectionSelection,
  drawNodeFault,
  drawNodeSelection,
} from "./decorations.js";
import { paintGroupFrames } from "./group-layer.js";
import {
  type DetailPolicy,
  detailPolicy,
  portsVisible,
} from "./level-of-detail.js";
import { type BadgeScale, drawNodeBadges, nodeBadges } from "./node-badges.js";
import {
  paintOverviewConnections,
  paintOverviewNodes,
} from "./overview-painter.js";
import type { PainterFaults } from "./painter-faults.js";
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
   * Painters receive it as `blocked`; the scene layer draws a padlock badge on the node.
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
  badgeScale: BadgeScale,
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
    const diagnostics = diagnosticsOf(e.record.status);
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
            diagnostics,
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
    if (selected) drawNodeSelection(ctx, bounds, frame.theme, unit);
    drawNodeBadges(
      ctx,
      bounds,
      nodeBadges(blocked, broken ? withError(diagnostics) : diagnostics),
      frame.theme,
      badgeScale,
    );
    ctx.restore();
  }
}

/** The badges of a node plus an error dot, unless it already has one. */
function withError(diagnostics: DiagnosticBadge[]): DiagnosticBadge[] {
  return diagnostics.some((d) => d.severity === "error")
    ? diagnostics
    : [...diagnostics, { severity: "error" }];
}

/**
 * Port glyphs run without a `save`/`restore` each (D4): the layer sets the state the
 * built-in glyphs use before every call and restores once at the end, so nothing leaks
 * into later layers. After a glyph throws, the layer's saved state is restored and saved
 * again, so whatever that glyph set (a clip) does not reach the next one.
 */
function paintPorts(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  list: readonly NodeEntry[],
  detail: DetailPolicy,
  unit: number,
): void {
  const fault = deps.fault ?? rethrowLater;
  const styleOf = createStyleLookup(frame.theme);
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  for (const e of list) {
    for (const anchor of e.anchors) {
      // Direct lookup: no port list per node and no search per anchor.
      const port = deps.reader.getPort(anchor.portId);
      if (!port || port.node !== e.id) continue;
      const style = styleOf(port.typeKey, port.id);
      ctx.fillStyle = style.portFill;
      ctx.strokeStyle = style.portStroke;
      ctx.lineWidth = unit;
      const glyph = deps.painters.portGlyphs.get(port.typeKey);
      // A glyph that threw is not called again for this port; the port stays undrawn.
      if (deps.faults?.has(anchor, glyph, frame.theme)) continue;
      try {
        glyph.paint(ctx, {
          port,
          position: anchor.position,
          normal: anchor.normal,
          style,
          detail,
          unit,
          unconfirmed: deps.state.isUnconfirmed?.(port.id) === true,
        });
      } catch (error) {
        fault(error);
        deps.faults?.add(anchor, glyph, frame.theme);
        ctx.restore();
        ctx.save();
        setMatrix(ctx, frame.worldToDevice);
      }
    }
  }
  ctx.restore();
}

/** Paint pre-resolved entries by z-layer. Shared by the scene and move previews. */
export function paintEntries(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  nodes: readonly NodeEntry[],
  connections: readonly ConnectionEntry[],
): void {
  const zoom = frame.viewport.zoom;
  const detail = detailPolicy(zoom, frame.theme);
  const unit = frame.theme.screenSpaceLines ? 1 / zoom : 1;
  // Overview draws nodes and connections in style batches, without painters (D3).
  const overview = detail.level === "overview";
  // The node padlock takes the group frame padlock's size, so the two never differ.
  const badgeScale: BadgeScale = {
    px: 1 / zoom,
    line: unit,
    lockSizePx: deps.scene.groupMetrics.lockSizePx,
  };
  for (const layer of deps.zOrder) {
    switch (layer) {
      case "connection":
        if (overview)
          paintOverviewConnections(ctx, frame, connections, deps.state, unit);
        else paintConnections(ctx, deps, frame, connections, detail, unit);
        break;
      case "node":
        if (overview)
          paintOverviewNodes(ctx, frame, nodes, deps.state, unit, badgeScale);
        else paintNodes(ctx, deps, frame, nodes, detail, unit, badgeScale);
        break;
      case "port":
        // Hidden when zoomed out; picking skips them below the same zoom.
        // A threshold under the overview zoom (such as 0) keeps them at overview too.
        if (portsVisible(zoom, frame.theme))
          paintPorts(ctx, deps, frame, nodes, detail, unit);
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
  paintGroupFrames(
    ctx,
    {
      painter: deps.painters.group.get(),
      metrics: deps.scene.groupMetrics,
      state: deps.state,
      ...(deps.fault ? { fault: deps.fault } : {}),
    },
    frame,
    groups,
  );
  for (const item of deps.scene.queryRect(frame.visibleWorld, "painted")) {
    if (hidden?.(item.id)) continue;
    if (item.kind === "node") {
      const e = deps.scene.node(item.id);
      if (e) nodes.push(e);
    } else {
      const e = deps.scene.connection(item.id);
      if (e) connections.push(e);
    }
  }
  paintEntries(ctx, deps, frame, nodes, connections);
  return {
    nodes: nodes.length,
    connections: connections.length,
    groups: groups.length,
  };
}
