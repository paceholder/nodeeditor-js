/**
 * Overview painting (D3).
 *
 * Below the theme's `lodOverviewBelow` the scene layer calls no node or connection
 * painters. Nodes are drawn as their hit bounds, added to one path per resolved style
 * (fill, stroke, line width) and filled and stroked once. Connections are added to one
 * path per resolved stroke style and stroked once; a cubic only a few pixels long on
 * screen, or a polyline whose box is small on screen, becomes a line. Paths still end at
 * the port anchors.
 *
 * Decorations, selection outlines and the padlock are drawn per entity after each layer's
 * batches, so they always sit on top. Canvas state is set once per batch, with one
 * save/restore per layer and none per entity. Batches keep first-seen order over the
 * paint-ordered entry list, so the output is deterministic.
 */
import {
  type ConnectionEntry,
  compose,
  type NodeEntry,
  type PathGeometry,
  type Rect,
  transformRect,
} from "../../../core/index.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import { tracePath } from "../primitives/trace-path.js";
import {
  type ResolvedStyle,
  resolveConnectionStyle,
  resolveNodeStyle,
} from "../theme/resolve-style.js";
import { drawConnectionSelection, drawNodeSelection } from "./decorations.js";
import { drawNodePadlock, type PadlockScale } from "./node-padlock.js";

/** A cubic whose control polygon is shorter than this on screen (CSS px) is a line. */
const LINE_BELOW_PX = 3;
/** A polyline whose vertex box is smaller than this on screen (CSS px) is a line. */
const POLYLINE_LINE_BELOW_PX = 12;

/**
 * An entity's decorations at overview: `has` is asked first, so the many entities without
 * any cost no transform or style.
 */
export interface OverviewDecorations<E, D> {
  has(e: E): boolean;
  readonly draw: D;
}

export interface OverviewState {
  isSelected(id: string): boolean;
  isBlocked?(id: string): boolean;
}

interface Batch<T> {
  readonly style: ResolvedStyle;
  readonly items: T[];
}

/** Group entries by a style key, keeping first-seen order of keys and entries. */
function batches<T>(
  list: readonly T[],
  styleOf: (entry: T) => ResolvedStyle | undefined,
  keyOf: (style: ResolvedStyle) => string,
): Batch<T>[] {
  const byKey = new Map<string, Batch<T>>();
  const out: Batch<T>[] = [];
  for (const entry of list) {
    const style = styleOf(entry);
    if (!style) continue;
    const key = keyOf(style);
    let batch = byKey.get(key);
    if (!batch) {
      batch = { style, items: [] };
      byKey.set(key, batch);
      out.push(batch);
    }
    batch.items.push(entry);
  }
  return out;
}

function polygonLength(p: Extract<PathGeometry, { kind: "cubic" }>): number {
  return (
    Math.hypot(p.c1.x - p.p0.x, p.c1.y - p.p0.y) +
    Math.hypot(p.c2.x - p.c1.x, p.c2.y - p.c1.y) +
    Math.hypot(p.p1.x - p.c2.x, p.p1.y - p.c2.y)
  );
}

/** The larger side of a polyline's vertex box, without allocating. */
function polylineSpan(p: Extract<PathGeometry, { kind: "polyline" }>): number {
  let minX = Math.min(p.p0.x, p.p1.x);
  let maxX = Math.max(p.p0.x, p.p1.x);
  let minY = Math.min(p.p0.y, p.p1.y);
  let maxY = Math.max(p.p0.y, p.p1.y);
  for (const v of p.via) {
    minX = Math.min(minX, v.x);
    maxX = Math.max(maxX, v.x);
    minY = Math.min(minY, v.y);
    maxY = Math.max(maxY, v.y);
  }
  return Math.max(maxX - minX, maxY - minY);
}

function traceSimplified(
  ctx: CanvasRenderingContext2D,
  path: PathGeometry,
  zoom: number,
): void {
  if (path.kind === "cubic" && polygonLength(path) * zoom < LINE_BELOW_PX) {
    ctx.moveTo(path.p0.x, path.p0.y);
    ctx.lineTo(path.p1.x, path.p1.y);
    return;
  }
  if (path.kind === "polyline") {
    // Corners without arcs; a polyline whose vertex box is under the threshold is a
    // line between its endpoints, which still meet the ports.
    ctx.moveTo(path.p0.x, path.p0.y);
    if (polylineSpan(path) * zoom >= POLYLINE_LINE_BELOW_PX)
      for (const v of path.via) ctx.lineTo(v.x, v.y);
    ctx.lineTo(path.p1.x, path.p1.y);
    return;
  }
  tracePath(ctx, path);
}

/** Context transform on return: unchanged (one save/restore around the layer). */
export function paintOverviewConnections(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  list: readonly ConnectionEntry[],
  state: OverviewState,
  unit: number,
  /** Draws connection decorations (world space); omitted: none. */
  decorate?: OverviewDecorations<
    ConnectionEntry,
    (e: ConnectionEntry, style: ResolvedStyle) => void
  >,
): void {
  const zoom = frame.viewport.zoom;
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const groups = batches(
    list,
    (e) => (e.path ? resolveConnectionStyle(frame.theme, e.record) : undefined),
    (s) => `${s.connectionColor}|${s.connectionWidth}`,
  );
  for (const { style, items } of groups) {
    ctx.beginPath();
    for (const e of items) if (e.path) traceSimplified(ctx, e.path, zoom);
    ctx.lineWidth = style.connectionWidth * unit;
    ctx.strokeStyle = style.connectionColor;
    ctx.stroke();
  }
  for (const e of list) {
    if (e.path && state.isSelected(e.id))
      drawConnectionSelection(ctx, e.path, frame.theme, unit);
  }
  if (decorate)
    for (const e of list)
      if (e.path && decorate.has(e))
        decorate.draw(e, resolveConnectionStyle(frame.theme, e.record));
  ctx.restore();
}

/**
 * How strongly an icon node's block is filled with its icon colour at the overview level.
 * An icon is mostly thin lines on empty space, so a light fill under a full-colour outline
 * keeps it about as heavy as a card, while it keeps its colour.
 */
export const OVERVIEW_ICON_FILL_ALPHA = 0.2;

interface OverviewNodeStyles {
  styleOf(node: NodeEntry["record"]): ResolvedStyle;
  /** True for a style derived for an icon node: its fill is drawn light. */
  isIcon(style: ResolvedStyle): boolean;
}

/**
 * The style lookup of overview nodes: a type drawn as an icon takes its icon colour for
 * fill and outline. One derived style per resolved style, so nodes that share a theme
 * object share it.
 */
function overviewNodeStyles(
  frame: PaintFrame,
  isIconType: (type: string) => boolean,
): OverviewNodeStyles {
  const icons = new Map<ResolvedStyle, ResolvedStyle>();
  const derived = new Set<ResolvedStyle>();
  return {
    styleOf(node) {
      const style = resolveNodeStyle(frame.theme, node);
      if (!isIconType(node.type)) return style;
      let icon = icons.get(style);
      if (!icon) {
        const color = style.iconTint;
        icon = { ...style, nodeFill: color, nodeStroke: color };
        icons.set(style, icon);
        derived.add(icon);
      }
      return icon;
    },
    isIcon: (style) => derived.has(style),
  };
}

/** Context transform on return: unchanged (one save/restore around the layer). */
export function paintOverviewNodes(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  list: readonly NodeEntry[],
  state: OverviewState,
  unit: number,
  padlock: PadlockScale,
  isIcon: (type: string) => boolean,
  /** Draws node decorations (node-local space); omitted: none. */
  decorate?: OverviewDecorations<
    NodeEntry,
    (e: NodeEntry, bounds: Rect<"local">, style: ResolvedStyle) => void
  >,
): void {
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  const styles = overviewNodeStyles(frame, isIcon);
  const groups = batches(
    list,
    (e) => styles.styleOf(e.record),
    (s) =>
      `${styles.isIcon(s) ? "icon" : "node"}|${s.nodeFill}|${s.nodeStroke}|${s.nodeLineWidth}`,
  );
  for (const { style, items } of groups) {
    ctx.beginPath();
    for (const e of items) {
      const r = e.hitBounds;
      ctx.rect(r.x, r.y, r.w, r.h);
    }
    const icon = styles.isIcon(style);
    ctx.fillStyle = style.nodeFill;
    if (icon) ctx.globalAlpha = OVERVIEW_ICON_FILL_ALPHA;
    ctx.fill();
    if (icon) ctx.globalAlpha = 1;
    ctx.lineWidth = style.nodeLineWidth * unit;
    ctx.strokeStyle = style.nodeStroke;
    ctx.stroke();
  }
  // Decorations shown at this level (the status border always), then selection and the padlock.
  if (decorate) {
    for (const e of list) {
      // Most nodes have none: skip the transform and style for them.
      if (!decorate.has(e)) continue;
      setMatrix(ctx, compose(frame.worldToDevice, e.toWorld));
      decorate.draw(
        e,
        transformRect(e.toLocal, e.bodyBounds),
        resolveNodeStyle(frame.theme, e.record),
      );
    }
  }
  // Selection and the padlock stay visible at every level.
  for (const e of list) {
    const selected = state.isSelected(e.id);
    const blocked = state.isBlocked?.(e.id) === true;
    if (!selected && !blocked) continue;
    setMatrix(ctx, compose(frame.worldToDevice, e.toWorld));
    const bounds = transformRect(e.toLocal, e.bodyBounds);
    if (selected) drawNodeSelection(ctx, bounds, frame.theme, unit);
    if (blocked) drawNodePadlock(ctx, bounds, frame.theme, padlock);
  }
  ctx.restore();
}
