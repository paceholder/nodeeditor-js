/**
 * Default group frame painter: a filled rounded rectangle and a border, with the title, the
 * pin and the padlock on the frame's top edge, each in a gap of the border, like the
 * legend of a fieldset. States differ by more than color: the border is dashed when idle,
 * solid and thicker when selected, and doubled while a dragged node is about to join; the
 * padlock is drawn closed or open. The gaps are cut by one clip, so every state keeps them.
 *
 * The frame is painted beneath the connections; the title and icons (`paintLegend`) above
 * them, over a halo of the canvas colour, so a wire that leaves through the top edge runs
 * under the title instead of through it.
 */
import type { Rect } from "../../../core/index.js";
import { drawPadlock, drawPin } from "../primitives/icons.js";
import type {
  GroupFramePainter,
  GroupFramePaintInput,
} from "../registries/painter-types.js";
import { createTextMeasurer, type TextMeasurer } from "./text-measure.js";

/** Space between a gap's edge and what sits in it, in CSS pixels. */
export const GROUP_EDGE_GAP_PX = 4;
/** Space between the title and the start of the frame's straight top edge, in CSS pixels. */
const TITLE_INSET_PX = 6;
/** Width of the halo behind the title and the icons, in CSS pixels. */
const HALO_PX = 4;
const ICON_LINE_PX = 1.5;

/**
 * Where the default painter starts the title: just past the rounded corner. `unit` is
 * world units per CSS pixel. The title editor opens its field here too.
 */
export function groupTitleStart(
  frame: Rect<"world">,
  theme: { readonly groupRadius: number },
  unit: number,
): number {
  return frame.x + Math.max(0, theme.groupRadius) + TITLE_INSET_PX * unit;
}

/**
 * What sits on the top edge: the fitted title (empty for none), where it starts, and
 * whether the pin and padlock are drawn.
 */
interface Legend {
  readonly shown: boolean;
  readonly icons: boolean;
  readonly title: string;
  readonly titleX: number;
}

function legendOf(
  ctx: CanvasRenderingContext2D,
  input: GroupFramePaintInput,
  measurer: TextMeasurer,
): Legend {
  const { group, frame, pinBox, theme, unit, detail, state } = input;
  const shown = detail.level !== "overview";
  const icons = shown && input.icons;
  const titleX = groupTitleStart(frame, theme, unit);
  // While the title is edited, its field is the title: no text and no gap under it.
  if (!shown || !detail.title || group.title === "" || state.editing)
    return { shown, icons, title: "", titleX };
  ctx.font = theme.font;
  const gap = GROUP_EDGE_GAP_PX * unit;
  // Without the icons the title may run to the frame's straight edge.
  const end = icons ? pinBox.x - gap : frame.x + frame.w - theme.groupRadius;
  const room = Math.max(0, end - titleX - gap);
  return { shown, icons, title: measurer.fit(ctx, group.title, room), titleX };
}

export function createGroupFramePainter(): GroupFramePainter {
  // Per painter instance, never module-level.
  const measurer = createTextMeasurer();
  return {
    paint(ctx, input) {
      const { frame, titleStrip, lockBox, pinBox } = input;
      const { style, theme, unit, state } = input;
      const outline = (inset: number): void => {
        ctx.beginPath();
        ctx.roundRect(
          frame.x + inset,
          frame.y + inset,
          Math.max(0, frame.w - 2 * inset),
          Math.max(0, frame.h - 2 * inset),
          Math.max(0, theme.groupRadius - inset),
        );
      };
      outline(0);
      ctx.fillStyle = style.groupFill;
      ctx.fill();

      // The gaps in the top edge for what the legend draws there.
      const legend = legendOf(ctx, input, measurer);
      const gap = GROUP_EDGE_GAP_PX * unit;
      const gaps: Rect<"world">[] = [];
      if (legend.icons)
        gaps.push(
          span(pinBox.x - gap, lockBox.x + lockBox.w + gap, titleStrip),
        );
      if (legend.shown) {
        if (legend.title !== "")
          gaps.push(
            span(
              legend.titleX - gap,
              legend.titleX + measurer.width(ctx, legend.title) + gap,
              titleStrip,
            ),
          );
      }

      ctx.save();
      // The clip replaces the current path: trace the outline again after it.
      if (clipOutside(ctx, frame, gaps)) outline(0);
      if (state.joinTarget) {
        ctx.setLineDash([]);
        ctx.strokeStyle = theme.groupJoinColor;
        ctx.lineWidth = 2 * unit;
        ctx.stroke();
        outline(4 * unit);
        ctx.stroke();
      } else if (state.selected) {
        ctx.setLineDash([]);
        ctx.strokeStyle = theme.selectionColor;
        ctx.lineWidth = theme.selectionWidth * unit;
        ctx.stroke();
      } else {
        ctx.setLineDash([6 * unit, 4 * unit]);
        ctx.strokeStyle = style.groupStroke;
        ctx.lineWidth = unit;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    },

    paintLegend(ctx, input) {
      const { group, frame, lockBox, pinBox, style, theme, px } = input;
      const legend = legendOf(ctx, input, measurer);
      if (!legend.shown) return;
      // Icons keep their size on screen, strokes included.
      const line = ICON_LINE_PX * px;
      const halo = HALO_PX * px;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      // Halo first, in the canvas colour, then the icons and the title.
      if (legend.icons) {
        ctx.strokeStyle = theme.backgroundColor;
        ctx.fillStyle = theme.backgroundColor;
        drawPadlock(ctx, lockBox, group.locked, line + halo);
        drawPin(ctx, pinBox, group.pinned, line + halo);
        ctx.strokeStyle = style.groupTitleColor;
        ctx.fillStyle = style.groupTitleColor;
        drawPadlock(ctx, lockBox, group.locked, line);
        drawPin(ctx, pinBox, group.pinned, line);
      }
      if (legend.title === "") return;
      ctx.font = theme.font;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.lineWidth = halo;
      ctx.strokeStyle = theme.backgroundColor;
      ctx.strokeText(legend.title, legend.titleX, frame.y);
      ctx.fillText(legend.title, legend.titleX, frame.y);
    },
  };
}

/** A gap from `x0` to `x1` across the title strip. */
function span(x0: number, x1: number, strip: Rect<"world">): Rect<"world"> {
  return { x: x0, y: strip.y, w: Math.max(0, x1 - x0), h: strip.h };
}

/** Clip to everything around `frame` except the `gaps`; false (and no clip) without gaps. */
function clipOutside(
  ctx: CanvasRenderingContext2D,
  frame: Rect<"world">,
  gaps: readonly Rect<"world">[],
): boolean {
  if (gaps.length === 0) return false;
  const m = Math.max(frame.w, frame.h);
  ctx.beginPath();
  ctx.rect(frame.x - m, frame.y - m, frame.w + 2 * m, frame.h + 2 * m);
  for (const g of gaps) ctx.rect(g.x, g.y, g.w, g.h);
  ctx.clip("evenodd");
  return true;
}
