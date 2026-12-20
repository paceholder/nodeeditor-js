// Shows a distance on the canvas while its slider moves, as a paint program shows the size
// of a brush. It is drawn by the demo on the view's interaction layer.
import type { GraphModel } from "@paceholder/nodeeditor-js";
import type { mountView } from "@paceholder/nodeeditor-js/view";
import { SYMBOLS } from "./symbols.js";

/** How long the preview stays after the last change. */
const HOLD_MS = 900;

export interface Distances {
  readonly reach: number;
  readonly radiusPx: number;
}

export function createDistancePreview(
  view: ReturnType<typeof mountView>,
  model: GraphModel,
  distances: () => Distances,
) {
  let shown: keyof Distances | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const boxes = () =>
    model.reader.nodes().flatMap((node) => {
      const type = SYMBOLS.find((s) => s.type === node.type);
      if (!type) return [];
      // A symbol's position is its middle; the box starts at its top-left corner.
      const { width: w, height: h } = type;
      const x = node.position.x - w / 2;
      const y = node.position.y - h / 2;
      return [{ id: node.id, type, x, y, w, h }];
    });

  const remove = view.interactionPainters.add({
    paint(ctx, frame) {
      if (!shown) return;
      ctx.save();
      ctx.strokeStyle = frame.theme.alignmentGuideColor;
      ctx.lineWidth = 1 / frame.viewport.zoom;
      ctx.setLineDash([4 / frame.viewport.zoom, 4 / frame.viewport.zoom]);
      const all = boxes();
      if (shown === "radiusPx") {
        // A ring around every port: a fixed size on screen, whatever the zoom.
        const r = distances().radiusPx / frame.viewport.zoom;
        for (const box of all) {
          for (const port of box.type.ports) {
            const { x = 0, y = 0 } = port.placement ?? {};
            ctx.beginPath();
            ctx.arc(box.x + x * box.w, box.y + y * box.h, r, 0, 2 * Math.PI);
            ctx.stroke();
          }
        }
      } else {
        // The reach around one symbol: the selected one, or the first.
        const [selected] = view.selection.nodes();
        const box = all.find((b) => b.id === selected) ?? all[0];
        if (box) {
          const d = distances().reach * Math.max(box.w, box.h);
          ctx.strokeRect(box.x - d, box.y - d, box.w + 2 * d, box.h + 2 * d);
        }
      }
      ctx.restore();
    },
  });

  return {
    show(which: keyof Distances) {
      shown = which;
      view.invalidate("interaction");
      clearTimeout(timer);
      timer = setTimeout(() => {
        shown = undefined;
        view.invalidate("interaction");
      }, HOLD_MS);
    },
    dispose() {
      clearTimeout(timer);
      remove();
    },
  };
}
