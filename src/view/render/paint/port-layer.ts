/**
 * Port glyph painting, one node's ports at a time, so the scene layer can draw them over
 * their own node and under the nodes above it.
 */

import type { NodeEntry } from "../../../core/index.js";
import { rethrowLater } from "../../platform/rethrow-later.js";
import { type PaintFrame, setMatrix } from "../primitives/frame.js";
import { createStyleLookup } from "../theme/resolve-style.js";
import type { DetailPolicy } from "./level-of-detail.js";
import type { SceneLayerDeps } from "./scene-layer.js";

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
    ctx.save();
    setMatrix(ctx, frame.worldToDevice);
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
    ctx.restore();
  };
}
