/**
 * The decorations of the wire a connect or reconnect gesture draws. A new connection has none
 * over empty canvas; on a port the connection policy accepts it takes those a finished
 * connection between the two ports would have, with the direction the model's direction
 * policy would give it. A reconnect keeps the moved connection's own decorations from the
 * first frame, its moved end following the pointer. Context: world space on return too.
 */
import type {
  ConnectionRecord,
  Endpoint,
  GraphReader,
  PathGeometry,
} from "../../../../core/index.js";
import type { DecorationCache } from "../../decorations/decoration-cache.js";
import type { ConnectionDecoration } from "../../decorations/decoration-types.js";
import {
  type PaintFrame,
  setMatrix,
  sizeUnit,
} from "../../primitives/frame.js";
import type { PainterRegistries } from "../../registries/painters.js";
import { resolveStyle } from "../../theme/resolve-style.js";
import { contained, paintWireDecorations } from "../decoration-layer.js";
import {
  decorationShown,
  detailPolicy,
  portsVisible,
} from "../level-of-detail.js";
import type { ToolPreview } from "./preview-types.js";

type WirePreview = Extract<ToolPreview, { kind: "connect" | "reconnect" }>;

export interface GestureDecorationDeps {
  readonly reader: GraphReader;
  readonly painters: Pick<PainterRegistries, "decorations">;
  readonly decorations?: DecorationCache;
  readonly fault?: (error: unknown) => void;
}

interface Wire {
  readonly ends: readonly [Endpoint, Endpoint];
  readonly kind: string;
  readonly id: string;
  readonly list: readonly ConnectionDecoration[];
}

function wireOf(
  cache: DecorationCache,
  reader: GraphReader,
  preview: WirePreview,
): Wire | undefined {
  if (preview.kind === "reconnect") {
    const record: ConnectionRecord | undefined = reader.getConnection(
      preview.connection,
    );
    if (!record) return undefined;
    const moved = record.ends[preview.end === "first" ? 0 : 1];
    return {
      ends: [preview.source, moved],
      kind: record.kind,
      id: record.id,
      list: cache.connection(record),
    };
  }
  const target = preview.target;
  if (!target) return undefined;
  const kind = preview.candidates.find((c) => c.endpoint.port === target.port)
    ?.evaluation.connectionKind;
  // No plan for this port: the wire stays plain.
  if (kind === undefined) return undefined;
  const ends = [preview.source, target] as const;
  return { ends, kind, id: "", list: cache.proposed({ kind, ends }) };
}

export function paintGestureDecorations(
  ctx: CanvasRenderingContext2D,
  deps: GestureDecorationDeps,
  frame: PaintFrame,
  preview: WirePreview,
  path: PathGeometry | undefined,
): void {
  const cache = deps.decorations;
  if (!cache || !path) return;
  let wire: Wire | undefined;
  contained(deps, () => {
    wire = wireOf(cache, deps.reader, preview);
  });
  if (!wire || wire.list.length === 0) return;
  const zoom = frame.viewport.zoom;
  const detail = detailPolicy(zoom, frame.theme);
  const ports = portsVisible(zoom, frame.theme);
  ctx.save();
  setMatrix(ctx, frame.worldToDevice);
  paintWireDecorations(
    ctx,
    {
      cache,
      painters: deps.painters.decorations,
      ...(deps.fault ? { fault: deps.fault } : {}),
    },
    { path, record: { ends: wire.ends } },
    wire.list,
    resolveStyle(frame.theme, { type: wire.kind, id: wire.id }),
    {
      px: 1 / zoom,
      unit: sizeUnit(frame.theme, zoom),
      theme: frame.theme,
    },
    (like) => decorationShown(like, detail, ports),
  );
  ctx.restore();
}
