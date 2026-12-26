/**
 * The scene layer's decoration pass: what every entity's decorations need in one frame, the
 * call per node and per connection, and the area to query so that an entity just outside the
 * view whose decorations reach into it is drawn too.
 */

import {
  type ConnectionEntry,
  type NodeEntry,
  type Rect,
  rect,
} from "../../../core/index.js";
import type { DecorationCache } from "../decorations/decoration-cache.js";
import type {
  DecorationDetail,
  DecorationScale,
} from "../decorations/decoration-types.js";
import { type PaintFrame, sizeUnit } from "../primitives/frame.js";
import type { DecorationRegistry } from "../registries/painters.js";
import type { ResolvedStyle } from "../theme/resolve-style.js";
import {
  decorationReach,
  hasShownDecorations,
  paintConnectionDecorations,
  paintNodeDecorations,
} from "./decoration-layer.js";
import type { PaintFault } from "./painter-faults.js";

export interface DecorationPassDeps {
  /** The view's decorations; omitted: none are drawn. */
  readonly decorations?: DecorationCache;
  readonly painters: DecorationRegistry;
  readonly fault?: PaintFault;
}

/** Draws the decorations of one entity after its painter. */
export interface DecorationPass {
  /** Whether the node has a decoration shown at this level. */
  nodeHas(e: NodeEntry): boolean;
  /** Whether the connection has a decoration shown at this level. */
  connectionHas(e: ConnectionEntry): boolean;
  /** Context transform: node-local space. */
  node(
    ctx: CanvasRenderingContext2D,
    e: NodeEntry,
    bounds: Rect<"local">,
    style: ResolvedStyle,
  ): void;
  /** Context transform: world space. */
  connection(
    ctx: CanvasRenderingContext2D,
    e: ConnectionEntry,
    style: ResolvedStyle,
  ): void;
}

function scaleOf(frame: PaintFrame): DecorationScale {
  const zoom = frame.viewport.zoom;
  return {
    px: 1 / zoom,
    unit: sizeUnit(frame.theme, zoom),
    theme: frame.theme,
  };
}

/** The pass for one frame; `undefined` when the view draws no decorations. */
export function decorationPass(
  deps: DecorationPassDeps,
  frame: PaintFrame,
  shown: (like: DecorationDetail) => boolean,
): DecorationPass | undefined {
  if (!deps.decorations) return undefined;
  const layer = {
    cache: deps.decorations,
    painters: deps.painters,
    ...(deps.fault ? { fault: deps.fault } : {}),
  };
  const scale = scaleOf(frame);
  return {
    nodeHas: (e) =>
      hasShownDecorations(layer, () => layer.cache.node(e.record), shown, e.id),
    connectionHas: (e) =>
      hasShownDecorations(
        layer,
        () => layer.cache.connection(e.record),
        shown,
        e.id,
      ),
    node: (ctx, e, bounds, style) =>
      paintNodeDecorations(ctx, layer, e, bounds, style, scale, shown),
    connection: (ctx, e, style) =>
      paintConnectionDecorations(ctx, layer, e, style, scale, shown),
  };
}

/** The visible area grown by the largest decoration reach. */
export function decoratedArea(
  deps: DecorationPassDeps,
  frame: PaintFrame,
): Rect<"world"> {
  const v = frame.visibleWorld;
  const reach = deps.decorations
    ? decorationReach(deps.painters, scaleOf(frame))
    : 0;
  return reach > 0
    ? rect<"world">(v.x - reach, v.y - reach, v.w + 2 * reach, v.h + 2 * reach)
    : v;
}
