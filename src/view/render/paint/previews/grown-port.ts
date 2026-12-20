/** A port's own glyph drawn again, larger, over the port: how a gesture makes a port answer. */
import type {
  GeometryScene,
  GraphReader,
  WorldAnchor,
} from "../../../../core/index.js";
import { rethrowLater } from "../../../platform/rethrow-later.js";
import { textDirectionOf } from "../../primitives/text-direction.js";
import type { PainterRegistries } from "../../registries/painters.js";
import type { ResolvedStyle } from "../../theme/resolve-style.js";
import { growAbout } from "../port-layer.js";

export interface GrownPortEnv {
  readonly reader: GraphReader;
  readonly scene: Pick<GeometryScene, "node">;
  readonly painters: Pick<PainterRegistries, "portGlyphs">;
  readonly fault?: (error: unknown) => void;
}

/**
 * Paints the port of anchor `a` grown by `k` about its position, without its label.
 * `connected` overrides what the model says. Context transform: world space.
 */
export function paintGrownPort(
  ctx: CanvasRenderingContext2D,
  env: GrownPortEnv,
  a: WorldAnchor,
  style: ResolvedStyle,
  unit: number,
  k: number,
  connected?: boolean,
): void {
  const port = env.reader.getPort(a.portId);
  if (!port) return;
  ctx.save();
  growAbout(ctx, a.position, k);
  ctx.fillStyle = style.portFill;
  ctx.strokeStyle = style.nodeStroke;
  ctx.lineWidth = unit;
  try {
    env.painters.portGlyphs.get(port.type).paint(ctx, {
      port,
      position: a.position,
      normal: a.normal,
      style,
      detail: {
        level: "full",
        title: true,
        secondaryLabels: false,
        selection: true,
      },
      unit,
      unconfirmed: false,
      connected: connected ?? env.reader.connectionsOfPort(port.id).length > 0,
      hovered: true,
      textDirection: textDirectionOf(
        env.scene.node(port.node)?.toWorld ?? { a: 1, b: 0 },
      ),
    });
  } catch (error) {
    (env.fault ?? rethrowLater)(error);
  }
  ctx.restore();
}
