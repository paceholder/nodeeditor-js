/**
 * Pairs of ports a snapped node brings together while hold to connect is on, each with what
 * the connection policy says: an outline around an accepted pair, in the ports' shape, that fills
 * clockwise from the top while the hold lasts, a dashed one while a validator decides, one in the
 * error colour around a rejected pair, and a callout wherever the answer needs words (the same
 * words as under a dragged wire's end). Of joined pairs that touch, both ports are drawn as
 * connected, in the selection colour and one step larger, as under the pointer. No wire is drawn
 * between ports at one point.
 */
import { type Point, worldToViewport } from "../../../../core/index.js";
import {
  type PaintFrame,
  setMatrix,
  sizeUnit,
} from "../../primitives/frame.js";
import { HOVER_SCALE } from "../../primitives/port-mark.js";
import { resolvePortStyle } from "../../theme/resolve-style.js";
import { shapeOfPair, strokeShare } from "../pair-outline.js";
import { type GrownPortEnv, paintGrownPort } from "./grown-port.js";
import { endpointAnchor, wordsFor } from "./port-answers.js";
import { type CalloutBox, drawPortCallout } from "./port-callout.js";
import type { HeldPair } from "./preview-types.js";

export interface Held {
  readonly pairs: readonly HeldPair[];
  /** They have been held long enough: the release connects them. */
  readonly confirmed: boolean;
  /** Share of the outline that is filled, 0 to 1; omitted: the whole outline is drawn. */
  readonly progress?: number;
}

/** From the port's edge to the outline, CSS pixels. */
const OUTLINE_GAP_PX = 3;
/** Opacity of the part of the outline still to be filled. */
const TRACK_ALPHA = 0.3;
const PENDING_DASH_PX = [3, 3] as const;
/** Between two callouts stacked on the same side, CSS pixels; room for the pointer. */
const STACK_GAP_PX = 10;

/** Context transform: any; unchanged on return. */
export function paintHeldPairs(
  ctx: CanvasRenderingContext2D,
  env: GrownPortEnv,
  frame: PaintFrame,
  held: Held,
): void {
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  for (const pair of held.pairs) paintPair(ctx, env, frame, pair, held);
  ctx.restore();
  paintReasons(ctx, frame, held.pairs);
}

function paintPair(
  ctx: CanvasRenderingContext2D,
  env: GrownPortEnv,
  frame: PaintFrame,
  pair: HeldPair,
  { confirmed, progress }: Held,
): void {
  const { theme, viewport } = frame;
  const px = 1 / viewport.zoom;
  const unit = sizeUnit(theme, viewport.zoom);
  if (confirmed) {
    // The moved port last: it belongs to the node in the user's hand.
    for (const end of [pair.target, pair.moving]) {
      const anchor = endpointAnchor(env.scene, end);
      const port = env.reader.getPort(end.port);
      if (!anchor || !port) continue;
      const style = {
        ...resolvePortStyle(theme, port, env.reader.getNode(port.node)),
        portFill: theme.selectionColor,
      };
      // A glyph that draws its hovered state grows by itself.
      const drawsHover = env.painters.portGlyphs.get(port.type).drawsHover;
      paintGrownPort(
        ctx,
        env,
        { ...anchor, position: pair.position as Point<"world"> },
        style,
        unit,
        drawsHover ? 1 : HOVER_SCALE,
        true,
      );
    }
  }
  const { state } = pair.evaluation;
  const rejected =
    state === "incompatible" || state === "occupied" || state === "unavailable";
  const shape = shapeOfPair(theme, env.reader, {
    a: pair.moving.port,
    b: pair.target.port,
  });
  if (!shape) return;
  const r =
    shape.radius * unit * (confirmed ? HOVER_SCALE : 1) + OUTLINE_GAP_PX * px;
  ctx.setLineDash(
    state === "pending" ? PENDING_DASH_PX.map((d) => d * px) : [],
  );
  ctx.lineWidth = theme.selectionWidth * px;
  ctx.strokeStyle = rejected ? theme.errorColor : theme.selectionColor;
  const outline = (share: number): void =>
    strokeShare(ctx, pair.position as Point<"world">, r, shape.square, share);
  if (progress === undefined) {
    outline(1);
    return;
  }
  ctx.save();
  ctx.globalAlpha *= TRACK_ALPHA;
  outline(1);
  ctx.restore();
  outline(progress);
}

/**
 * The callouts, one per distinct answer: those of the upper pairs open above them and stack
 * upwards, the others below and downwards, so several reasons stay readable.
 */
function paintReasons(
  ctx: CanvasRenderingContext2D,
  frame: PaintFrame,
  pairs: readonly HeldPair[],
): void {
  const seen = new Set<string>();
  const said: {
    readonly at: Point<"viewport">;
    readonly title: string;
    readonly detail: string | undefined;
  }[] = [];
  for (const { evaluation, position } of pairs) {
    const words = wordsFor(evaluation.state, evaluation.reason);
    if (!words) continue;
    const key = `${words.title}\n${words.detail ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    said.push({
      at: worldToViewport(frame.viewport, position as Point<"world">),
      title: words.title,
      detail: words.detail,
    });
  }
  if (said.length === 0) return;
  said.sort((a, b) => a.at.y - b.at.y);
  const above = Math.floor(said.length / 2);
  ctx.save();
  setMatrix(ctx, frame.viewportToDevice);
  let box: CalloutBox | undefined;
  const say = (i: number, below: boolean): void => {
    const s = said[i];
    if (!s) return;
    const clear = !box
      ? 0
      : below
        ? box.y + box.h + STACK_GAP_PX - s.at.y
        : s.at.y - box.y + STACK_GAP_PX;
    // The callout opens on the side away from this point.
    const from = { ...s.at, y: s.at.y + (below ? -1 : 1) };
    box = drawPortCallout(ctx, s.title, s.detail, frame, s.at, from, clear);
  };
  for (let i = above - 1; i >= 0; i--) say(i, false);
  box = undefined;
  for (let i = above; i < said.length; i++) say(i, true);
  ctx.restore();
}
