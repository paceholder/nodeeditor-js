/**
 * Fallback painters (task 3.1): what is drawn when nothing is registered for a key. The
 * placeholder box, a round port dot, and a stroked path. Presets replace them later;
 * they exist so an unconfigured view still shows the graph.
 */

import { deepFreeze } from "../../platform/deep-freeze.js";
import { createConnectionPainter } from "../presets/connection-painter.js";
import { placeholderNodePainter } from "../primitives/placeholder.js";
import { paintPortMark } from "../primitives/port-mark.js";
import type {
  ConnectionPainter,
  NodePainter,
  PortGlyphPainter,
} from "./painter-types.js";

/** Unregistered node types show the placeholder. */
export const fallbackNodePainter: NodePainter = placeholderNodePainter;

/** A plain rounded box with a centered title; handy for apps and tests. */
export const boxNodePainter: NodePainter = deepFreeze({
  paint(ctx, { node, bounds, style, detail, unit }) {
    ctx.beginPath();
    ctx.roundRect(bounds.x, bounds.y, bounds.w, bounds.h, style.nodeRadius);
    ctx.fillStyle = style.nodeFill;
    ctx.fill();
    ctx.lineWidth = style.nodeLineWidth * unit;
    ctx.strokeStyle = style.nodeStroke;
    ctx.stroke();
    if (detail.title && node.title) {
      ctx.fillStyle = style.textColor;
      ctx.font = style.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        node.title,
        bounds.x + bounds.w / 2,
        bounds.y + bounds.h / 2,
      );
    }
  },
});

export const fallbackPortGlyphPainter: PortGlyphPainter = deepFreeze({
  paint(ctx, { position, style, unit, connected }) {
    paintPortMark(
      ctx,
      position,
      style,
      style.portRadius * unit,
      unit,
      connected,
    );
  },
});

/** Connection kinds without a painter get the preset's plain line, themed dashes included. */
export const fallbackConnectionPainter: ConnectionPainter = deepFreeze(
  createConnectionPainter(),
);
