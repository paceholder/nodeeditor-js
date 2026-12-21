/**
 * `view.exportImage`: the view's side of an image export (D1).
 *
 * Reads the options, and before each pass hands the export the area and what to paint it with:
 * the view's painters, theme and decorations, an item state without the session's marks (D3),
 * and the scene raising no node. The area is the drawn content or the selection, padded, or the
 * part of the world the view shows. Nodes with HTML content within the area are listed as
 * missing; the view's own drag previews and the app's hidden entities follow the item state.
 */
import {
  type GeometryScene,
  type GraphReader,
  type NodeId,
  type Rect,
  type Result,
  rectsIntersect,
  type SceneItemKind,
} from "../core/index.js";
import type { AssetService } from "./render/assets/asset-service.js";
import type { DecorationCache } from "./render/decorations/decoration-cache.js";
import type { ExportBackground } from "./render/export/export-paint.js";
import { type ImageExport, runExport } from "./render/export/export-run.js";
import type { ImageExportRejection } from "./render/export/export-size.js";
import type { SelectedIds } from "./render/export/export-state.js";
import {
  drawnBounds,
  exportItemState,
  selectionShown,
} from "./render/export/export-state.js";
import type { PainterRegistries } from "./render/registries/painters.js";
import type { ThemeTokens } from "./render/theme/tokens.js";

export interface ImageExportOptions {
  /**
   * What to draw: `"content"` the whole graph (default), `"view"` the part of the world the view
   * shows now, `"selection"` the selected nodes, groups and connections and the connections
   * between selected nodes.
   */
  readonly area?: "content" | "view" | "selection";
  /** Image pixels per world unit, whatever the view's zoom. Default 2. */
  readonly scale?: number;
  /** World units of margin around the content or the selection. Default 16; not used for `"view"`. */
  readonly padding?: number;
  /** `"theme"`: the theme's background colour without the grid (default). `"transparent"`: none. */
  readonly background?: ExportBackground;
  /** Milliseconds to wait for pictures still loading. Default 10,000. */
  readonly timeoutMs?: number;
}

export interface ViewExportDeps {
  readonly document: Document;
  readonly signal: AbortSignal;
  readonly bound: () =>
    | { readonly reader: GraphReader; readonly scene: GeometryScene }
    | undefined;
  readonly painters: PainterRegistries;
  readonly zOrder: readonly SceneItemKind[];
  readonly theme: () => ThemeTokens;
  readonly decorations: DecorationCache | undefined;
  readonly selection: SelectedIds;
  /** The app's own hidden entities. */
  readonly appHidden: (id: string) => boolean;
  /** The part of the world the view shows; undefined while it has no size. */
  readonly visibleWorld: () => Rect<"world"> | undefined;
  readonly nodesWithContent: () => readonly NodeId[];
  readonly createAssets: () => AssetService;
}

function invalid(message: string): Result<never, ImageExportRejection> {
  return {
    ok: false,
    rejection: { code: "out-of-range", message, entities: [] },
  };
}

export function exportImage(
  deps: ViewExportDeps,
  options: ImageExportOptions = {},
): Promise<Result<ImageExport, ImageExportRejection>> {
  const area = options.area ?? "content";
  const scale = options.scale ?? 2;
  const padding = options.padding ?? 16;
  const timeoutMs = options.timeoutMs ?? 10_000;
  if (!(scale > 0 && Number.isFinite(scale)))
    return Promise.resolve(invalid("The scale must be a positive number"));
  if (!(padding >= 0 && Number.isFinite(padding)))
    return Promise.resolve(invalid("The padding must be zero or more"));
  if (!(timeoutMs >= 0))
    return Promise.resolve(invalid("The time limit must be zero or more"));
  let hidden: (id: string) => boolean = () => false;
  return runExport({
    document: deps.document,
    signal: deps.signal,
    scale,
    background: options.background ?? "theme",
    timeoutMs,
    createAssets: deps.createAssets,
    subject() {
      const bound = deps.bound();
      if (!bound) return undefined;
      const { reader, scene } = bound;
      const shown =
        area === "selection"
          ? selectionShown(deps.selection, reader)
          : undefined;
      const state = exportItemState(shown, deps.appHidden);
      hidden = state.isHidden ?? hidden;
      const drawn =
        area === "view"
          ? deps.visibleWorld()
          : drawnBounds(reader, scene, hidden);
      return {
        area: drawn,
        ...(area === "view" ? {} : { padding }),
        deps: {
          reader,
          scene: scene.withRaised(undefined),
          painters: deps.painters,
          zOrder: deps.zOrder,
          theme: deps.theme(),
          state,
          ...(deps.decorations ? { decorations: deps.decorations } : {}),
        },
      };
    },
    overlays(within) {
      const bound = deps.bound();
      if (!bound) return [];
      const { reader, scene } = bound;
      return deps
        .nodesWithContent()
        .filter((id) => {
          const body = scene.node(id)?.bodyBounds;
          return (
            body !== undefined && !hidden(id) && rectsIntersect(body, within)
          );
        })
        .sort((a, b) => (reader.seqOf(a) ?? 0) - (reader.seqOf(b) ?? 0));
    },
  });
}
