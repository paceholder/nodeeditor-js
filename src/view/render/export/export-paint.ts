/**
 * One pass of an export: the area painted into a canvas at full detail (D2).
 *
 * The frame is built at zoom 1 with the export's scale in the place of the device pixel ratio,
 * so the level of detail, which depends on the zoom alone, is the closest one. The background is
 * the theme's colour without the grid, or left transparent. A pass reports the pictures that
 * were still loading or failed and the entities whose painter threw, so the export knows whether
 * to wait and what to list as missing.
 */
import type {
  GeometryScene,
  GraphReader,
  Rect,
  SceneItemKind,
} from "../../../core/index.js";
import type { AssetService } from "../assets/asset-service.js";
import type { DrawResult } from "../assets/asset-types.js";
import type { DecorationCache } from "../decorations/decoration-cache.js";
import { createPainterFaults } from "../paint/painter-faults.js";
import { type ItemState, paintScene } from "../paint/scene-layer.js";
import { createPaintFrame } from "../primitives/frame.js";
import type { PainterRegistries } from "../registries/painters.js";
import type { ThemeTokens } from "../theme/tokens.js";

export type ExportBackground = "theme" | "transparent";

/** What every pass of one export paints with. */
export interface ExportSceneDeps {
  readonly reader: GraphReader;
  /** The view's scene, raising no node (raised nodes are the selected ones). */
  readonly scene: GeometryScene;
  readonly painters: PainterRegistries;
  readonly zOrder: readonly SceneItemKind[];
  readonly theme: ThemeTokens;
  readonly state: ItemState;
  /** The export's own asset service (D4). */
  readonly assets: AssetService;
  readonly decorations?: DecorationCache;
}

export interface ExportPicture {
  readonly area: Rect<"world">;
  /** Image pixels per world unit. */
  readonly scale: number;
  readonly background: ExportBackground;
}

export interface ExportPass {
  /** Pictures that were drawn at less than the image's sharpness, or not at all. */
  readonly pending: ReadonlySet<string>;
  readonly failed: ReadonlySet<string>;
  /** Entities whose painter threw, drawn with the error mark. */
  readonly faulted: ReadonlySet<string>;
}

/** The asset service, with each picture's answer of this pass written down by reference. */
function recordingAssets(
  assets: AssetService,
  answers: Map<string, DrawResult>,
): AssetService {
  // The worst answer of a reference wins: a tint still loading keeps it pending.
  const rank: Record<DrawResult, number> = { drawn: 0, pending: 1, failed: 2 };
  return {
    ...assets,
    drawer(ctx, scale) {
      const drawer = assets.drawer(ctx, scale);
      return {
        drawAsset(ref, rect, tint) {
          const result = drawer.drawAsset(ref, rect, tint);
          const before = answers.get(ref);
          if (before === undefined || rank[result] > rank[before])
            answers.set(ref, result);
          return result;
        },
      };
    },
  };
}

/** Paint the picture into `ctx`, whose canvas is already the image's size. */
export function paintExport(
  ctx: CanvasRenderingContext2D,
  deps: ExportSceneDeps,
  picture: ExportPicture,
): ExportPass {
  const { area, scale } = picture;
  if (typeof ctx.reset === "function") ctx.reset();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  if (picture.background === "theme") {
    ctx.fillStyle = deps.theme.backgroundColor;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }
  const frame = createPaintFrame(
    { width: area.w, height: area.h, dpr: scale },
    { zoom: 1, panX: -area.x, panY: -area.y },
    deps.theme,
  );
  const answers = new Map<string, DrawResult>();
  const faulted = new Set<string>();
  paintScene(
    ctx,
    {
      reader: deps.reader,
      scene: deps.scene,
      painters: deps.painters,
      zOrder: deps.zOrder,
      state: deps.state,
      assets: recordingAssets(deps.assets, answers),
      // A fresh record per pass: a painter that threw is tried again on the next one.
      faults: createPainterFaults(),
      fault: (_error, entity) => {
        if (entity !== undefined) faulted.add(entity);
      },
      ...(deps.decorations ? { decorations: deps.decorations } : {}),
    },
    frame,
  );
  const pending = new Set<string>();
  const failed = new Set<string>();
  for (const [ref, result] of answers) {
    if (result === "pending") pending.add(ref);
    else if (result === "failed") failed.add(ref);
  }
  return { pending, failed, faulted };
}
