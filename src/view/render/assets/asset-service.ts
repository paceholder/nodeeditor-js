/**
 * Asset service.
 *
 * Lifecycle per asset: unrequested -> resolving -> decoding -> ready | failed. The app's
 * resolver supplies bytes; with no resolver nothing is fetched and the asset reads as
 * failed. Ready assets are rasterized per zoom bucket into a byte-budgeted LRU cache;
 * while a sharper bucket is prepared the nearest cached one is drawn scaled.
 *
 * Eviction keeps what the frames draw: bitmaps drawn or stored in the frame being painted
 * or the last painted one are pinned (results arrive between frames, and the next frame
 * draws the same set). An asset whose last bitmap is evicted keeps its decoded source,
 * so drawing it again rasterizes without asking the resolver. Only when bitmaps alone
 * cannot make room are whole assets released, those drawn in neither of those frames,
 * least recently drawn first. When the frame's own set exceeds the budget the cache stays
 * over it (`stats().overBudget`) instead of evicting what it is about to draw. Failures
 * are sticky: an asset is not retried until `retry(ref)` or a new resolver, which keeps
 * a broken asset from causing a request per frame. The service owns its state and
 * `dispose()` releases every decoded source and cached bitmap.
 *
 * A tint is part of an asset's identity: each (reference, tint) pair is its own entry,
 * decoded from the source the resolver returned once for the reference, with
 * `currentColor` replaced by the tint. A tint that is not a plain CSS colour is ignored.
 */
import type { Rect } from "../../../core/index.js";
import type {
  AssetDiagnostic,
  AssetFailureCode,
  AssetOptions,
  AssetResolver,
  AssetService,
  AssetSource,
  AssetStatus,
  DrawResult,
} from "./asset-types.js";
import { createBitmapCache } from "./bitmap-cache.js";

export type { AssetService, AssetStats } from "./asset-types.js";

import { type DecodedAsset, type DecodeResult, decodeAsset } from "./decode.js";
import { safeTint } from "./tint.js";
import {
  bucketExponent,
  MAX_BUCKET_EXP,
  MIN_BUCKET_EXP,
  nearestBucket,
  rasterSize,
} from "./zoom-bucket.js";

/** Test seams: the decode step, so Node tests can use fake bitmaps. */
export interface AssetServiceSeams {
  readonly decode?: (
    source: AssetSource,
    maxSvgChars?: number,
    tint?: string,
  ) => Promise<DecodeResult>;
}

interface Entry {
  readonly ref: string;
  /** A colour that passed `safeTint`, or none. */
  readonly tint: string | undefined;
  status: AssetStatus;
  decoded?: DecodedAsset;
  /** Bucket exponents being rendered now. */
  readonly rendering: Set<number>;
  /** The frame number of the last draw; entries drawn in the current frame are pinned. */
  drawnIn: number;
  /** Bytes the decoded source counts against the budget. */
  sourceBytes: number;
}

const MAX_DIAGNOSTICS = 200;
/** Entry key: the reference, plus the tint for a tinted variant. */
const variantKey = (ref: string, tint: string | undefined): string =>
  tint === undefined ? ref : `${ref}\u0001${tint}`;
const keyOf = (key: string, exp: number): string => `${key}\u0000${exp}`;

export function createAssetService(
  options: AssetOptions = {},
  seams: AssetServiceSeams = {},
): AssetService {
  const decode = seams.decode ?? decodeAsset;
  let resolve = options.resolve;
  const cache = createBitmapCache<ImageBitmap>({
    ...(options.budgetBytes === undefined
      ? {}
      : { budgetBytes: options.budgetBytes }),
  });
  const entries = new Map<string, Entry>();
  /** The resolver's answer per reference, shared by every tint of it. */
  const sources = new Map<string, Promise<AssetSource>>();
  const diagnostics = new Map<string, AssetDiagnostic>();
  /** The variant of each reference that was last drawn: it stays on screen while the next tint is prepared. */
  const shown = new Map<string, string>();
  /** Set when a variant left the screen, so the frame's end has something to release. */
  let released = false;
  const handlers = new Set<() => void>();
  const counts = { resolves: 0, rasterizations: 0 };
  let frame = 0;
  let over = false;
  let disposed = false;

  const notify = (): void => {
    for (const h of [...handlers]) h();
  };

  function fail(
    key: string,
    entry: Entry,
    code: AssetFailureCode,
    message: string,
  ): void {
    entry.status = "failed";
    entry.decoded?.release();
    delete entry.decoded;
    cache.unreserve(key);
    // No size of a failed asset stays cached (a rasterization of one size failed).
    dropBitmaps(key);
    diagnostics.delete(key);
    diagnostics.set(key, { ref: entry.ref, code, message });
    if (diagnostics.size > MAX_DIAGNOSTICS) {
      const oldest = diagnostics.keys().next();
      if (!oldest.done) diagnostics.delete(oldest.value);
    }
    notify();
  }

  /**
   * Bring the cache within budget without touching the current frame's set: unpinned
   * bitmaps first, then whole ready assets drawn in neither this frame nor the last and
   * with nothing rendering, least recently drawn first. What remains over is pinned.
   */
  function trim(): void {
    cache.trim();
    if (cache.overBudget()) {
      const idle = [...entries]
        .filter(
          ([, e]) =>
            e.status === "ready" &&
            e.drawnIn < frame - 1 &&
            e.rendering.size === 0,
        )
        .sort(([, a], [, b]) => a.drawnIn - b.drawnIn);
      for (const [key] of idle) {
        if (!cache.overBudget()) break;
        forget(key);
      }
    }
    over = cache.overBudget();
  }

  /** Stale results (disposed service, retried or replaced entry) are dropped. */
  const current = (key: string, entry: Entry): boolean =>
    !disposed && entries.get(key) === entry;

  /** One resolver call per reference, whatever the number of tints. */
  function sourceOf(ref: string): Promise<AssetSource> {
    let source = sources.get(ref);
    if (!source) {
      counts.resolves++;
      source = (resolve as AssetResolver["resolve"])(ref);
      sources.set(ref, source);
    }
    return source;
  }

  async function load(key: string, entry: Entry): Promise<void> {
    let source: AssetSource;
    try {
      source = await sourceOf(entry.ref);
    } catch (e) {
      if (current(key, entry)) {
        fail(key, entry, "resolve-failed", e instanceof Error ? e.message : "");
      }
      return;
    }
    if (!current(key, entry)) return;
    entry.status = "decoding";
    const decoded = await decode(source, options.maxSvgChars, entry.tint);
    if (!current(key, entry)) {
      if (decoded.ok) decoded.value.release();
      return;
    }
    if (!decoded.ok) {
      fail(key, entry, decoded.code, decoded.message);
      return;
    }
    entry.decoded = decoded.value;
    entry.sourceBytes = decoded.value.bytes;
    cache.reserve(key, entry.sourceBytes);
    entry.status = "ready";
    diagnostics.delete(key);
    trim();
    notify();
  }

  function request(key: string, ref: string, tint: string | undefined): Entry {
    const entry: Entry = {
      ref,
      tint,
      status: "resolving",
      rendering: new Set(),
      drawnIn: frame,
      sourceBytes: 0,
    };
    entries.set(key, entry);
    if (!resolve) {
      fail(key, entry, "no-resolver", "no asset resolver is configured");
    } else {
      void load(key, entry);
    }
    return entry;
  }

  function render(key: string, entry: Entry, exp: number): void {
    const decoded = entry.decoded;
    if (!decoded || entry.rendering.has(exp)) return;
    entry.rendering.add(exp);
    counts.rasterizations++;
    decoded
      .rasterize(rasterSize(decoded, exp))
      .then((bitmap) => {
        entry.rendering.delete(exp);
        if (!current(key, entry)) return bitmap.close();
        // Stored for the frame that asked for it: pinned like a drawn bitmap.
        cache.set(keyOf(key, exp), bitmap);
        cache.pin(keyOf(key, exp));
        trim();
        notify();
      })
      .catch(() => {
        entry.rendering.delete(exp);
        if (current(key, entry)) {
          fail(key, entry, "decode-failed", "rasterization failed");
        }
      });
  }

  function draw(
    ctx: CanvasRenderingContext2D,
    ref: string,
    rect: Rect<"local">,
    scale: number,
    requestedTint: string | undefined,
  ): DrawResult {
    if (disposed) return "failed";
    const tint = safeTint(requestedTint);
    const id = variantKey(ref, tint);
    const entry = entries.get(id) ?? request(id, ref, tint);
    entry.drawnIn = frame;
    const result = drawVariant(ctx, id, entry, rect, scale, true);
    if (result === "drawn") {
      if (shown.get(ref) !== id) released = true;
      shown.set(ref, id);
    } else if (result === "pending") {
      // A new tint is not ready yet: keep the previous one on screen, so a theme change
      // does not blink the icon. The new tint replaces it when it is ready (`notify`).
      const before = shown.get(ref);
      const old =
        before === undefined || before === id ? undefined : entries.get(before);
      if (before !== undefined && old?.status === "ready") {
        old.drawnIn = frame;
        drawVariant(ctx, before, old, rect, scale, false);
      }
    }
    return result;
  }

  function drawVariant(
    ctx: CanvasRenderingContext2D,
    id: string,
    entry: Entry,
    rect: Rect<"local">,
    scale: number,
    prepare: boolean,
  ): DrawResult {
    if (entry.status === "failed") return "failed";
    const decoded = entry.decoded;
    if (entry.status !== "ready" || !decoded) return "pending";
    const wanted = bucketExponent((rect.w * scale) / decoded.width, decoded);
    let key = keyOf(id, wanted);
    let bitmap = cache.get(key);
    if (!bitmap) {
      // A stand-in that is about to be replaced is only drawn: nothing new is prepared for it.
      if (prepare) render(id, entry, wanted);
      const ready: number[] = [];
      for (let e = MIN_BUCKET_EXP; e <= MAX_BUCKET_EXP; e++) {
        if (cache.has(keyOf(id, e))) ready.push(e);
      }
      const near = nearestBucket(ready, wanted);
      if (near === undefined) return "pending";
      key = keyOf(id, near);
      bitmap = cache.get(key);
    }
    if (!bitmap) return "pending";
    cache.pin(key);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, rect.x, rect.y, rect.w, rect.h);
    return "drawn";
  }

  function dropBitmaps(key: string): void {
    for (let e = MIN_BUCKET_EXP; e <= MAX_BUCKET_EXP; e++) {
      cache.delete(keyOf(key, e));
    }
  }

  /** Entry keys of every tint of a reference, the untinted one included. */
  function variantsOf(ref: string): string[] {
    return [...entries].filter(([, e]) => e.ref === ref).map(([key]) => key);
  }

  function forget(key: string): void {
    const entry = entries.get(key);
    if (!entry) return;
    entries.delete(key);
    if (shown.get(entry.ref) === key) shown.delete(entry.ref);
    entry.decoded?.release();
    cache.unreserve(key);
    diagnostics.delete(key);
    dropBitmaps(key);
    // The resolver's answer is kept while some tint of the reference still uses it.
    if (variantsOf(entry.ref).length === 0) sources.delete(entry.ref);
  }

  return {
    drawer: (ctx, scale) => ({
      drawAsset: (ref, rect, tint) => draw(ctx, ref, rect, scale, tint),
    }),
    status: (ref, tint) =>
      entries.get(variantKey(ref, safeTint(tint)))?.status ?? "unrequested",
    diagnostics: () => [...diagnostics.values()],
    retry(ref) {
      if (disposed) return;
      const failed = variantsOf(ref).filter(
        (key) => entries.get(key)?.status === "failed",
      );
      if (failed.length === 0) return;
      for (const key of failed) forget(key);
      sources.delete(ref);
      notify();
    },
    invalidate(ref) {
      if (disposed) return;
      if (ref === undefined) {
        for (const known of [...entries.keys()]) forget(known);
        sources.clear();
      } else {
        const known = variantsOf(ref);
        if (known.length === 0) return;
        for (const key of known) forget(key);
        sources.delete(ref);
      }
      notify();
    },
    setResolver(next) {
      resolve = next;
      sources.clear();
      for (const [key, entry] of [...entries]) {
        if (entry.status === "failed") forget(key);
      }
      notify();
    },
    endFrame() {
      frame++;
      cache.endFrame();
      // A variant that stayed on screen while its successor was prepared (a tint change)
      // is idle from now on: release it when the budget needs the room.
      if (released && cache.overBudget()) trim();
      released = false;
    },
    onChange(handler) {
      // A wrapper per subscription, so subscribing one function twice unsubscribes once.
      const entry = (): void => handler();
      handlers.add(entry);
      return () => void handlers.delete(entry);
    },
    stats: () => ({
      ...counts,
      cacheBytes: cache.bytes(),
      cacheEntries: cache.size(),
      sourceBytes: cache.reservedBytes(),
      pinnedBytes:
        cache.pinnedBytes() +
        [...entries.values()]
          .filter((e) => e.drawnIn >= frame - 1 && e.decoded)
          .reduce((sum, e) => sum + e.sourceBytes, 0),
      overBudget: over,
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const [key, entry] of entries) {
        entry.decoded?.release();
        cache.unreserve(key);
      }
      entries.clear();
      sources.clear();
      diagnostics.clear();
      handlers.clear();
      cache.clear();
    },
  };
}
