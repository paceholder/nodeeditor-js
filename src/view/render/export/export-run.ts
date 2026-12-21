/**
 * An export from start to PNG (D4, D5).
 *
 * Each pass measures the area again and paints the current model, so the image is always one
 * consistent state: the one at the last pass. While a picture is still loading, the export
 * waits for its asset service to report a change, then paints again, until no picture is
 * pending or the time is up. The asset service is the export's own, made from the view's
 * resolver and disposed at the end, also when the view is disposed meanwhile: loading pictures
 * at the image's scale never pushes the view's pictures out of its cache.
 */
import type { Rect, Result } from "../../../core/index.js";
import type { AssetService } from "../assets/asset-service.js";
import { canvasBlob, prepareCanvas } from "./export-canvas.js";
import { drawnExtent } from "./export-extent.js";
import {
  type ExportBackground,
  type ExportPass,
  type ExportSceneDeps,
  paintExport,
} from "./export-paint.js";
import {
  type ImageExportRejection,
  imageSize,
  padArea,
} from "./export-size.js";

/** What an export could not draw. All empty: the image is complete. */
export interface ImageExportMissing {
  /** Nodes in the area whose HTML content is not in the image. */
  readonly overlays: readonly string[];
  /** References of pictures that failed or had not loaded when the time was up. */
  readonly assets: readonly string[];
  /** Entities whose painter threw; the image shows the view's error mark for them. */
  readonly painters: readonly string[];
}

export interface ImageExport {
  /** The image as a PNG. */
  readonly blob: Blob;
  /** Its size in pixels. */
  readonly width: number;
  readonly height: number;
  readonly missing: ImageExportMissing;
}

/** What the export asks of the view before each pass. */
export interface ExportSubject {
  /** The area to draw, or undefined when it is empty. */
  readonly area: Rect<"world"> | undefined;
  /**
   * World units of margin around what is drawn. Given, the area is first grown to cover
   * whatever the painters draw past it (`drawnExtent`); omitted, the area is taken as it is.
   */
  readonly padding?: number;
  readonly deps: Omit<ExportSceneDeps, "assets">;
}

export interface ExportRunDeps {
  readonly document: Document;
  /** Aborted when the view is disposed. */
  readonly signal: AbortSignal;
  /** The view's state now; undefined when the view has no model. */
  readonly subject: () => ExportSubject | undefined;
  /** A new asset service with the view's resolver; the export disposes it. */
  readonly createAssets: () => AssetService;
  /** Nodes with HTML content within the area, in document order. */
  readonly overlays: (area: Rect<"world">) => readonly string[];
  readonly scale: number;
  readonly background: ExportBackground;
  readonly timeoutMs: number;
}

const DISPOSED: Result<never, ImageExportRejection> = Object.freeze({
  ok: false,
  rejection: Object.freeze({
    code: "disposed",
    message: "The view was disposed",
    entities: Object.freeze([]),
  }),
});

const NOTHING: Result<never, ImageExportRejection> = Object.freeze({
  ok: false,
  rejection: Object.freeze({
    code: "nothing-to-export",
    message: "The view has no model to export",
    entities: Object.freeze([]),
  }),
});

const EMPTY: Result<never, ImageExportRejection> = Object.freeze({
  ok: false,
  rejection: Object.freeze({
    code: "nothing-to-export",
    message: "The area to export is empty",
    entities: Object.freeze([]),
  }),
});

/**
 * Resolve on the asset service's next change, when `ms` have passed, or when the view is
 * disposed, whichever comes first.
 */
function nextChange(
  assets: AssetService,
  signal: AbortSignal,
  ms: number,
): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      off();
      clearTimeout(timer);
      signal.removeEventListener("abort", done);
      resolve();
    };
    const off = assets.onChange(done);
    const timer = setTimeout(done, Math.max(0, ms));
    signal.addEventListener("abort", done);
  });
}

const sorted = (ids: Iterable<string>): string[] => [...ids].sort();

export async function runExport(
  deps: ExportRunDeps,
): Promise<Result<ImageExport, ImageExportRejection>> {
  if (deps.signal.aborted) return DISPOSED;
  const assets = deps.createAssets();
  const canvas = deps.document.createElement("canvas");
  const deadline = performance.now() + deps.timeoutMs;
  try {
    let last:
      | { pass: ExportPass; area: Rect<"world">; width: number; height: number }
      | undefined;
    for (;;) {
      const subject = deps.subject();
      if (!subject) return NOTHING;
      const sceneDeps = { ...subject.deps, assets };
      const area =
        subject.area && subject.padding !== undefined
          ? padArea(
              drawnExtent(deps.document, sceneDeps, subject.area),
              subject.padding,
            )
          : subject.area;
      if (!area) return EMPTY;
      const size = imageSize(area, deps.scale);
      if (!size.ok) return size;
      const ctx = prepareCanvas(canvas, size.value, area, deps.scale);
      if (!ctx.ok) return ctx;
      const pass = paintExport(ctx.value, sceneDeps, {
        area,
        scale: deps.scale,
        background: deps.background,
      });
      last = { pass, area, ...size.value };
      const left = deadline - performance.now();
      if (pass.pending.size === 0 || left <= 0) break;
      await nextChange(assets, deps.signal, left);
      if (deps.signal.aborted) return DISPOSED;
    }
    let blob: Blob;
    try {
      blob = await canvasBlob(canvas);
    } catch {
      return {
        ok: false,
        rejection: {
          code: "image-too-large",
          message: `This browser could not encode an image of ${last.width} x ${last.height} pixels`,
          entities: [],
        },
      };
    }
    if (deps.signal.aborted) return DISPOSED;
    const { pass } = last;
    return {
      ok: true,
      value: {
        blob,
        width: last.width,
        height: last.height,
        missing: {
          overlays: deps.overlays(last.area),
          assets: sorted([...pass.pending, ...pass.failed]),
          painters: sorted(pass.faulted),
        },
      },
    };
  } finally {
    assets.dispose();
    // The pixels are in the PNG; release the canvas's memory now.
    canvas.width = 0;
    canvas.height = 0;
  }
}
