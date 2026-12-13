// While the backend decides, a delegated creation has no node yet: the model lists a
// placeholder at the requested position (`model.placeholders()`), and the view hands it to
// interaction painters. The library draws nothing for it; this painter draws a dashed box
// the size of the node type, with "waiting for the backend" inside.
import type { NodeTypeRegistry } from "@paceholder/nodeeditor-js";
import type { InteractionPainter } from "@paceholder/nodeeditor-js/view";

export function placeholderPainter(
  registry: NodeTypeRegistry,
): InteractionPainter {
  return {
    paint(ctx, frame, state) {
      const list = state.placeholders?.() ?? [];
      if (list.length === 0) return;
      const zoom = frame.viewport.zoom;
      ctx.save();
      ctx.strokeStyle = frame.theme.nodeStroke;
      ctx.fillStyle = frame.theme.textColor;
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([6 / zoom, 4 / zoom]);
      ctx.font = "12px system-ui, sans-serif";
      ctx.textBaseline = "middle";
      for (const p of list) {
        const size = registry.get(p.type)?.defaultSize ?? {
          width: 140,
          height: 64,
        };
        // A node's position is the centre of its body.
        const left = p.position.x - size.width / 2;
        const top = p.position.y - size.height / 2;
        ctx.strokeRect(left, top, size.width, size.height);
        ctx.fillText(
          p.state === "unknown" ? "no answer" : "waiting for the backend…",
          left + 10,
          p.position.y,
        );
      }
      ctx.restore();
    },
  };
}
