/**
 * What the ports say while a wire is dragged, on the interaction layer (the scene is never
 * repainted for it). Ports near the pointer that the local rules reject fade under a
 * translucent disc, and the nearest allowed port grows as the pointer comes near. A port under
 * the wire's end that rejects it is outlined in the error colour; a rejection, a pending
 * answer and a needed choice are put into words in a callout. No other mark is drawn.
 * Context starts in any transform; sizes are CSS pixels.
 */
import {
  type Endpoint,
  type GeometryScene,
  type GraphReader,
  type WorldAnchor,
  worldToViewport,
} from "../../../../core/index.js";
import { rethrowLater } from "../../../platform/rethrow-later.js";
import {
  type PaintFrame,
  setMatrix,
  sizeUnit,
} from "../../primitives/frame.js";
import { tracePortShape } from "../../primitives/port-mark.js";
import { textDirectionOf } from "../../primitives/text-direction.js";
import type { PainterRegistries } from "../../registries/painters.js";
import {
  type ResolvedStyle,
  resolvePortStyle,
} from "../../theme/resolve-style.js";
import { growAbout } from "../port-layer.js";
import { drawPortCallout } from "./port-callout.js";
import type { ConnectCandidate, NearbyPort } from "./preview-types.js";

/** How far from the pointer the nearest port starts to grow, CSS pixels. */
const GROW_RANGE_PX = 40;
/** The most the nearest port grows. */
const MAX_GROWTH = 1.8;
/** What is left of a port that will not take the wire. */
const FADED = 0.35;

export interface PortAnswers {
  /** The end the wire comes from; the callout opens away from it. */
  readonly source?: Endpoint;
  readonly target: Endpoint | undefined;
  readonly candidates: readonly ConnectCandidate[];
  readonly nearby?: readonly NearbyPort[] | undefined;
}

export interface PortAnswersEnv {
  readonly reader: GraphReader;
  readonly scene: Pick<GeometryScene, "node">;
  readonly painters: Pick<PainterRegistries, "portGlyphs">;
  readonly fault?: (error: unknown) => void;
}

const same = (a: Endpoint, b: Endpoint | undefined) =>
  b !== undefined && a.node === b.node && a.port === b.port;

/**
 * How close the pointer is to a port `d` screen pixels away: 0 at the edge of the range where
 * ports start to answer, 1 on the port.
 */
export function closenessAt(d: number): number {
  return Math.max(0, Math.min(1, 1 - d / GROW_RANGE_PX));
}

/** The growth of the nearest allowed port at `d` screen pixels from the pointer. */
function growthAt(d: number): number {
  return 1 + (MAX_GROWTH - 1) * closenessAt(d);
}

/** The anchor of the port at endpoint `e`, if its node is in the scene. */
export function endpointAnchor(
  scene: Pick<GeometryScene, "node">,
  e: Endpoint,
): WorldAnchor | undefined {
  return scene.node(e.node)?.anchors.find((a) => a.portId === e.port);
}

export function paintPortAnswers(
  ctx: CanvasRenderingContext2D,
  env: PortAnswersEnv,
  frame: PaintFrame,
  answers: PortAnswers,
): void {
  const { theme, viewport } = frame;
  const px = 1 / viewport.zoom;
  const lineUnit = sizeUnit(theme, viewport.zoom);
  const nearest = answers.nearby?.find((p) => p.passes);
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  for (const p of answers.nearby ?? []) {
    const a = endpointAnchor(env.scene, p.endpoint);
    const port = env.reader.getPort(p.endpoint.port);
    if (!a || !port) continue;
    const style = resolvePortStyle(theme, port, env.reader.getNode(port.node));
    const k = p === nearest ? growthAt(p.distancePx) : 1;
    const r = style.portRadius * lineUnit * k;
    if (!p.passes) {
      // A port that will not take the wire fades under a disc of the canvas colour.
      tracePortShape(
        ctx,
        a.position,
        r + 1.5 * px,
        style.portShape === "square",
      );
      ctx.fillStyle = theme.backgroundColor;
      ctx.globalAlpha = 1 - FADED;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (k > 1) paintGrown(ctx, env, a, port.type, style, lineUnit, k);
  }
  ctx.restore();
  paintAnswer(ctx, env, frame, answers, nearest);
}

/** The port's own glyph again, grown by `k` about its anchor. */
function paintGrown(
  ctx: CanvasRenderingContext2D,
  env: PortAnswersEnv,
  a: WorldAnchor,
  type: string,
  style: ResolvedStyle,
  unit: number,
  k: number,
): void {
  const port = env.reader.getPort(a.portId);
  if (!port) return;
  ctx.save();
  growAbout(ctx, a.position, k);
  ctx.fillStyle = style.portFill;
  ctx.strokeStyle = style.nodeStroke;
  ctx.lineWidth = unit;
  try {
    env.painters.portGlyphs.get(type).paint(ctx, {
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
      connected: env.reader.connectionsOfPort(port.id).length > 0,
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

/** How far the rejection outline sits outside the port, and its width, CSS pixels. */
const OUTLINE_GAP_PX = 2;
const OUTLINE_WIDTH_PX = 2;

/** The words for an answer that needs them; an accepted port needs none. */
function wordsFor(
  state: ConnectCandidate["evaluation"]["state"],
  reason: string | undefined,
): { readonly title: string; readonly detail?: string } | undefined {
  switch (state) {
    case "incompatible":
    case "occupied":
    case "unavailable":
      return { title: "Can’t connect", ...(reason ? { detail: reason } : {}) };
    case "pending":
      return { title: "Checking…" };
    case "choice":
      return { title: "Several ways to connect" };
    case "compatible":
      return undefined;
  }
}

/**
 * The port under the wire's end: when it rejects the wire it is outlined in the error colour,
 * and whatever needs words (a rejection, a pending answer, a choice) is said in a callout.
 */
function paintAnswer(
  ctx: CanvasRenderingContext2D,
  env: PortAnswersEnv,
  frame: PaintFrame,
  answers: PortAnswers,
  nearest: NearbyPort | undefined,
): void {
  const { theme, viewport } = frame;
  const lineScale = sizeUnit(theme, viewport.zoom) * viewport.zoom;
  const c = answers.candidates[0];
  if (!c) return;
  const { state, reason } = c.evaluation;
  const words = wordsFor(state, reason);
  if (!words) return;
  const a = endpointAnchor(env.scene, c.endpoint);
  const port = env.reader.getPort(c.endpoint.port);
  if (!a || !port) return;
  const at = worldToViewport(viewport, a.position);
  ctx.save();
  setMatrix(ctx, frame.viewportToDevice);
  if (
    state === "incompatible" ||
    state === "occupied" ||
    state === "unavailable"
  ) {
    const style = resolvePortStyle(theme, port, env.reader.getNode(port.node));
    const k =
      nearest && same(c.endpoint, nearest.endpoint)
        ? growthAt(nearest.distancePx)
        : 1;
    const r =
      style.portRadius * lineScale * k + OUTLINE_GAP_PX + OUTLINE_WIDTH_PX / 2;
    tracePortShape(ctx, at, r, style.portShape === "square");
    ctx.lineWidth = OUTLINE_WIDTH_PX;
    ctx.strokeStyle = theme.errorColor;
    ctx.stroke();
  }
  const from = answers.source && endpointAnchor(env.scene, answers.source);
  drawPortCallout(
    ctx,
    words.title,
    words.detail,
    frame,
    at,
    from ? worldToViewport(viewport, from.position) : undefined,
  );
  ctx.restore();
}
