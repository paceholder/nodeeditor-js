/**
 * Drawing decorations after an entity's painter: asked of the view's decoration cache, placed
 * by the layout, shown by the detail rule of each painter, and drawn by the painters of the
 * decoration registry. Every painter call is isolated, as node and connection painters are,
 * and so is the app's policy: an entity whose policy or painter span throws is reported and
 * drawn without decorations.
 */

import type { ConnectionEntry, NodeEntry, Rect } from "../../../core/index.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import type { DecorationCache } from "../decorations/decoration-cache.js";
import {
  type Placed,
  placeNodeDecorations,
} from "../decorations/decoration-layout.js";
import type {
  ConnectionDecoration,
  Decoration,
  DecorationDetail,
  DecorationScale,
} from "../decorations/decoration-types.js";
import {
  placeConnectionDecorations,
  type WireShape,
} from "../decorations/decoration-wire-layout.js";
import type { DecorationRegistry } from "../registries/painters.js";
import type { ResolvedStyle } from "../theme/resolve-style.js";
import type { PaintFault } from "./painter-faults.js";

export interface DecorationLayerDeps {
  readonly cache: DecorationCache;
  readonly painters: DecorationRegistry;
  readonly fault?: PaintFault;
}

/** Run `f`, reporting what it throws through the layer's fault instead of ending the frame. */
export function contained(
  deps: { readonly fault?: PaintFault },
  f: () => void,
  /** The entity whose decorations are drawn, reported with an error. */
  entity?: string,
): void {
  try {
    f();
  } catch (error) {
    (deps.fault ?? rethrowLater)(error, entity);
  }
}

/** The largest reach of any registered decoration painter, in drawing units. */
export function decorationReach(
  painters: DecorationRegistry,
  scale: DecorationScale,
): number {
  let max = 0;
  for (const p of painters.painters()) max = Math.max(max, p.reach(scale));
  return max;
}

function draw<A>(
  ctx: CanvasRenderingContext2D,
  deps: DecorationLayerDeps,
  placed: readonly Placed<Decoration<A>>[],
  style: ResolvedStyle,
  scale: DecorationScale,
  entity: string | undefined,
): void {
  const fault = deps.fault ?? rethrowLater;
  for (const { decoration, place } of placed) {
    const painter = deps.painters.get(decoration.key);
    ctx.save();
    try {
      painter.paint(ctx, { place, data: decoration.data, style, scale });
    } catch (error) {
      fault(error, entity);
    } finally {
      ctx.restore();
    }
  }
}

function spanOf(
  deps: DecorationLayerDeps,
  style: ResolvedStyle,
  scale: DecorationScale,
): (d: Decoration<unknown>) => number {
  return (d) =>
    deps.painters.get(d.key).span?.({ data: d.data, style, scale }) ?? 0;
}

/**
 * Whether any decoration of the entity is shown at this level. Lets a pass that draws many
 * entities in batches skip the per-entity setup for the many that have none. A policy that
 * throws is reported and counts as none.
 */
export function hasShownDecorations(
  deps: DecorationLayerDeps,
  list: () => readonly Decoration<unknown>[],
  shown: (like: DecorationDetail) => boolean,
  /** The entity asked about, reported with an error. */
  entity: string,
): boolean {
  let has = false;
  contained(
    deps,
    () => {
      has = list().some((d) => shown(deps.painters.get(d.key).behavesLike));
    },
    entity,
  );
  return has;
}

/** Context transform: node-local space. */
export function paintNodeDecorations(
  ctx: CanvasRenderingContext2D,
  deps: DecorationLayerDeps,
  entry: NodeEntry,
  bounds: Rect<"local">,
  style: ResolvedStyle,
  scale: DecorationScale,
  shown: (like: DecorationDetail) => boolean,
): void {
  contained(
    deps,
    () => {
      const list = deps.cache
        .node(entry.record)
        .filter((d) => shown(deps.painters.get(d.key).behavesLike));
      if (list.length === 0) return;
      const placed = placeNodeDecorations(
        entry,
        bounds,
        list,
        scale.px,
        spanOf(deps, style, scale),
        style.nodeRadius,
      );
      draw(ctx, deps, placed, style, scale, entry.id);
    },
    entry.id,
  );
}

/** Context transform: world space. */
export function paintConnectionDecorations(
  ctx: CanvasRenderingContext2D,
  deps: DecorationLayerDeps,
  entry: ConnectionEntry,
  style: ResolvedStyle,
  scale: DecorationScale,
  shown: (like: DecorationDetail) => boolean,
): void {
  contained(deps, () =>
    paintWireDecorations(
      ctx,
      deps,
      entry,
      deps.cache.connection(entry.record),
      style,
      scale,
      shown,
      entry.id,
    ),
  );
}

/** Draw a list of decorations along any wire, such as a gesture's. Context: world space. */
export function paintWireDecorations(
  ctx: CanvasRenderingContext2D,
  deps: DecorationLayerDeps,
  entry: WireShape,
  decorations: readonly ConnectionDecoration[],
  style: ResolvedStyle,
  scale: DecorationScale,
  shown: (like: DecorationDetail) => boolean,
  /** The connection drawn, reported with an error; none for a gesture's wire. */
  entity?: string,
): void {
  contained(
    deps,
    () => {
      const list = decorations.filter((d) =>
        shown(deps.painters.get(d.key).behavesLike),
      );
      if (list.length === 0) return;
      const placed = placeConnectionDecorations(
        entry,
        list,
        scale.px,
        spanOf(deps, style, scale),
      );
      draw(ctx, deps, placed, style, scale, entity);
    },
    entity,
  );
}
