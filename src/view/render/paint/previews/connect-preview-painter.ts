/**
 * Connect preview painter: the provisional path, dashed, in the colour of the connection's
 * kind once it is known, and the port-shaped point at its loose end while that end is off a
 * port. What the ports answer is drawn by `port-answers.ts`. Context starts in world space.
 */
import {
  type ConnectionRouter,
  connectionId,
  exitFrame,
  type GeometryScene,
  type GraphReader,
  type GroupId,
  type PathGeometry,
  type PortId,
  type RouteEnd,
  rectContainsPoint,
  type WorldAnchor,
} from "../../../../core/index.js";
import { type PaintFrame, sizeUnit } from "../../primitives/frame.js";
import { tracePath } from "../../primitives/trace-path.js";
import { resolveConnectionStyle } from "../../theme/resolve-style.js";
import { styleOfPort } from "../pair-outline.js";
import { closenessAt, endpointAnchor } from "./port-answers.js";
import { paintPortPoint } from "./port-point.js";
import type { ToolPreview } from "./preview-types.js";

type ConnectPreview = Extract<ToolPreview, { kind: "connect" }>;

/**
 * The provisional path, routed with the default router: the connection's kind is
 * decided only at commit. A free end has no body and a normal facing back
 * toward the source, which gives a smooth curve or an L or S that follows the pointer.
 * Each end carries the group frame it leaves (`exitFrame`), as the stored wire will; the
 * free end counts as inside the source's group while the pointer is inside its frame.
 */
function pathTo(
  router: ConnectionRouter,
  scene: Pick<GeometryScene, "node" | "group">,
  preview: ConnectPreview,
  source: WorldAnchor,
  end: WorldAnchor | undefined,
) {
  const frameOf = (g: GroupId) => scene.group(g)?.frame;
  const sourceNode = scene.node(preview.source.node);
  const targetNode = preview.target && scene.node(preview.target.node);
  const sourceGroup = sourceNode?.record.group;
  const sourceFrame =
    sourceGroup === undefined ? undefined : frameOf(sourceGroup);
  const otherGroup =
    end && preview.target
      ? targetNode?.record.group
      : sourceFrame && rectContainsPoint(sourceFrame, preview.pointer)
        ? sourceGroup
        : undefined;
  const leaving = exitFrame(sourceGroup, otherGroup, frameOf);
  const first: RouteEnd = {
    position: source.position,
    normal: source.normal,
    body: sourceNode?.bodyBounds,
    ...(leaving ? { frame: leaving } : {}),
  };
  if (end && preview.target) {
    const entering = exitFrame(targetNode?.record.group, sourceGroup, frameOf);
    return router.route({
      first,
      second: {
        position: end.position,
        normal: end.normal,
        body: targetNode?.bodyBounds,
        ...(entering ? { frame: entering } : {}),
      },
      constraints: [],
    }).path;
  }
  const pointer = preview.pointer;
  const dx = source.position.x - pointer.x;
  const dy = source.position.y - pointer.y;
  const len = Math.hypot(dx, dy) || 1;
  const normal = approachNormal(scene, preview, { x: dx / len, y: dy / len });
  return router.route({
    first,
    second: { position: pointer, normal, body: undefined },
    constraints: [],
  }).path;
}

/**
 * The direction the loose end leaves in: back towards the source, turned towards the nearest
 * port that would take the wire as the pointer comes near it, by the same closeness that grows
 * that port. On the port it is the port's own direction, so the wire does not jump when the
 * end snaps to it.
 */
function approachNormal(
  scene: Pick<GeometryScene, "node">,
  preview: ConnectPreview,
  back: { readonly x: number; readonly y: number },
): { readonly x: number; readonly y: number } {
  const near = preview.nearby?.find((p) => p.passes);
  if (!near) return back;
  const anchor = scene
    .node(near.endpoint.node)
    ?.anchors.find((a) => a.portId === near.endpoint.port);
  if (!anchor) return back;
  const w = closenessAt(near.distancePx);
  const x = back.x + (anchor.normal.x - back.x) * w;
  const y = back.y + (anchor.normal.y - back.y) * w;
  const len = Math.hypot(x, y);
  // Opposite directions halfway cancel out: keep the port's own direction there.
  return len < 1e-6 ? anchor.normal : { x: x / len, y: y / len };
}

/** The kind the connection policy plans for the port under the pointer, if any. */
function plannedKind(preview: ConnectPreview): string | undefined {
  return preview.candidates.find(
    (c) => c.endpoint.port === preview.target?.port,
  )?.evaluation.connectionKind;
}

/**
 * The colour of the line: that of the connection's kind, as a finished connection has it,
 * as soon as the kind is known. It is known for a reconnect from the first frame, and for a
 * new connection once the target port gives a plan. Until then, the general colour.
 */
function lineColor(
  theme: PaintFrame["theme"],
  preview: ConnectPreview,
  moved: MovedConnection | undefined,
): string {
  const type = plannedKind(preview) ?? moved?.kind;
  if (type === undefined) return theme.connectionColor;
  return resolveConnectionStyle(theme, { kind: type, id: moved?.id ?? "" })
    .connectionColor;
}

export interface ConnectPreviewEnv {
  readonly reader: Pick<GraphReader, "getPort" | "getNode" | "getConnection">;
  readonly scene: Pick<GeometryScene, "node" | "group">;
}

/**
 * The port the loose end looks like: the one a moved end was pulled off, as under the grab cue,
 * or the one a new wire starts from.
 */
function looseLikePort(
  reader: ConnectPreviewEnv["reader"],
  preview: ConnectPreview,
  moved: MovedConnection | undefined,
): PortId {
  const from = preview.source.port;
  const ends = moved && reader.getConnection(connectionId(moved.id))?.ends;
  return ends?.find((e) => e.port !== from)?.port ?? from;
}

/** The connection a reconnect moves: its ID picks its own overrides, its kind the kind's. */
export interface MovedConnection {
  readonly id: string;
  readonly kind: string | undefined;
}

export function paintConnectPreview(
  ctx: CanvasRenderingContext2D,
  { reader, scene }: ConnectPreviewEnv,
  router: ConnectionRouter,
  frame: PaintFrame,
  preview: ConnectPreview,
  moved?: MovedConnection,
): PathGeometry | undefined {
  const { theme, viewport } = frame;
  // The wire being drawn follows the zoom like a stored one, dashes included.
  const unit = sizeUnit(theme, viewport.zoom);
  const source = endpointAnchor(scene, preview.source);
  if (!source) return undefined;
  const end = preview.target
    ? endpointAnchor(scene, preview.target)
    : undefined;

  const path = pathTo(router, scene, preview, source, end);
  ctx.lineCap = "round";
  ctx.lineWidth = theme.connectionWidth * unit;
  ctx.strokeStyle = lineColor(theme, preview, moved);
  // A dashed provisional wire reads as "not committed" without relying on color.
  ctx.setLineDash([6 * unit, 4 * unit]);
  ctx.beginPath();
  tracePath(ctx, path);
  ctx.stroke();
  ctx.setLineDash([]);
  // The loose end: the point the grab cue draws, while it is not on a port. On a port the
  // port itself answers (see `port-answers.ts`), so nothing stacks on it.
  const like = styleOfPort(
    theme,
    reader,
    looseLikePort(reader, preview, moved),
  );
  if (!end && like) {
    const { connectionWidth } = resolveConnectionStyle(theme, {
      kind: plannedKind(preview) ?? moved?.kind ?? "",
      id: moved?.id ?? "",
    });
    paintPortPoint(ctx, path.p1, { ...like, connectionWidth }, unit);
  }

  return path;
}
