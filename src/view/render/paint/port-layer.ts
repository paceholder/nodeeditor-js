/**
 * Port glyph painting, one node's ports at a time, so the scene layer can draw them over
 * their own node and under the nodes above it.
 */

import type { NodeEntry, Point } from "../../../core/index.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import { HOVER_SCALE } from "../primitives/port-mark.js";
import { textDirectionOf } from "../primitives/text-direction.js";
import { createStyleLookup } from "../theme/resolve-style.js";
import type { DetailPolicy } from "./level-of-detail.js";
import type { SceneLayerDeps } from "./scene-layer.js";

/** Scales the context by `k` about `at`. */
export function growAbout(
  ctx: CanvasRenderingContext2D,
  at: Point<"world">,
  k: number,
): void {
  ctx.translate(at.x, at.y);
  ctx.scale(k, k);
  ctx.translate(-at.x, -at.y);
}

/**
 * Port glyphs run without a `save`/`restore` each (D4): the painter sets the state the
 * built-in glyphs use before every call and restores once per node, so nothing leaks into
 * what is painted next. After a glyph throws, the saved state is restored and saved again,
 * so whatever that glyph set (a clip) does not reach the next one.
 */
export function createPortPainter(
  ctx: CanvasRenderingContext2D,
  deps: SceneLayerDeps,
  frame: PaintFrame,
  detail: DetailPolicy,
  unit: number,
): (e: NodeEntry) => void {
  const fault = deps.fault ?? rethrowLater;
  const styleOf = createStyleLookup(frame.theme);
  return (e) => {
    if (e.anchors.length === 0) return;
    // The node's connected ports, read once per node rather than once per port.
    const connected = new Set<string>();
    for (const c of deps.reader.connectionsOfNode(e.id))
      for (const end of c.ends) if (end.node === e.id) connected.add(end.port);
    const textDirection = textDirectionOf(e.toWorld);
    ctx.save();
    setMatrix(ctx, frame.worldToDevice);
    for (const anchor of e.anchors) {
      // Direct lookup: no port list per node and no search per anchor.
      const port = deps.reader.getPort(anchor.portId);
      if (!port || port.node !== e.id) continue;
      const style = styleOf(port.type, port.id);
      ctx.fillStyle = style.portFill;
      ctx.strokeStyle = style.nodeStroke;
      ctx.lineWidth = unit;
      const glyph = deps.painters.portGlyphs.get(port.type);
      // A glyph that threw is not called again for this port; the port stays undrawn.
      if (deps.faults?.has(anchor, glyph, frame.theme)) continue;
      const hovered = deps.state.isHovered(port.id);
      try {
        // The hovered port grows about its anchor, whatever its glyph draws, unless the glyph
        // draws its hovered state itself (the built-in one grows its mark, not its label).
        const grow = hovered && glyph.drawsHover !== true;
        if (grow) {
          ctx.save();
          growAbout(ctx, anchor.position, HOVER_SCALE);
        }
        glyph.paint(ctx, {
          port,
          position: anchor.position,
          normal: anchor.normal,
          style,
          detail,
          unit,
          unconfirmed: deps.state.isUnconfirmed?.(port.id) === true,
          connected: connected.has(port.id),
          hovered,
          textDirection,
        });
        if (grow) ctx.restore();
      } catch (error) {
        fault(error);
        deps.faults?.add(anchor, glyph, frame.theme);
        if (hovered && glyph.drawsHover !== true) ctx.restore();
        ctx.restore();
        ctx.save();
        setMatrix(ctx, frame.worldToDevice);
      }
    }
    ctx.restore();
  };
}
