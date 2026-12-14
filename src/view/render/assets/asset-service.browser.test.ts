/// <reference types="@vitest/browser-playwright" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { rect } from "../../../core/index.js";
import { solidSvg, until } from "../../browser-support.js";
import { type AssetService, createAssetService } from "./asset-service.js";
import type { AssetOptions } from "./asset-types.js";
import { screenSvg } from "./svg-safety.js";

const services: AssetService[] = [];
function service(options?: AssetOptions): AssetService {
  const s = createAssetService(options);
  services.push(s);
  return s;
}
afterEach(() => {
  for (const s of services.splice(0)) s.dispose();
  vi.restoreAllMocks();
});

function canvas(w = 100, h = 100) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  return { c, ctx };
}
const BOX = rect<"local">(0, 0, 40, 20);
const red = { kind: "svg", text: solidSvg(40, 20, "#ff0000") } as const;
/** An SVG source counts two bytes per character of the markup that is decoded. */
const RED_SOURCE_BYTES = (() => {
  const r = screenSvg(red.text);
  return r.ok ? r.value.text.length * 2 : Number.NaN;
})();

describe("asset service", () => {
  it("no resolver configured: nothing is fetched, a placeholder is requested", async () => {
    const fetchSpy = vi.spyOn(window, "fetch");
    const before = performance.getEntriesByType("resource").length;
    const s = service();
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    expect(d.drawAsset("pump-symbol", BOX)).toBe("failed");
    expect(d.drawAsset("pump-symbol", BOX)).toBe("failed");
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(performance.getEntriesByType("resource").length).toBe(before);
    expect(s.diagnostics().map((x) => x.code)).toEqual(["no-resolver"]);
    expect(s.status("pump-symbol")).toBe("failed");
  });

  it("painter draws an asset obtained through the app's resolver", async () => {
    const resolve = vi.fn(async () => red);
    const s = service({ resolve });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    expect(d.drawAsset("pump-symbol", BOX)).toBe("pending");
    await until(() => s.status("pump-symbol") === "ready");
    await until(() => d.drawAsset("pump-symbol", BOX) === "drawn");
    expect(resolve).toHaveBeenCalledWith("pump-symbol");
    const px = ctx.getImageData(20, 10, 1, 1).data;
    expect([px[0], px[1], px[2], px[3]]).toEqual([255, 0, 0, 255]);
  });

  it("repeated frames reuse bitmaps: one resolve and one rasterization", async () => {
    const resolve = vi.fn(async () => red);
    const s = service({ resolve });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    await until(() => d.drawAsset("sym", BOX) === "drawn");
    for (let frame = 0; frame < 20; frame++) {
      for (let i = 0; i < 25; i++) d.drawAsset("sym", BOX); // 500 draws
      await new Promise((r) => requestAnimationFrame(r));
    }
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(s.stats().rasterizations).toBe(1);
    expect(s.stats().cacheEntries).toBe(1);
  });

  it("zoom crosses a bucket: old bitmap drawn scaled, then a sharper one, then repaint", async () => {
    const s = service({ resolve: async () => red });
    const changes = vi.fn();
    s.onChange(changes);
    const { ctx } = canvas();
    await until(() => s.drawer(ctx, 1).drawAsset("sym", BOX) === "drawn");
    expect(s.stats().rasterizations).toBe(1);
    changes.mockClear();

    const sharp = s.drawer(ctx, 4); // device px per unit 4 => bucket 2
    expect(sharp.drawAsset("sym", BOX)).toBe("drawn"); // nearest bucket, no gap
    await until(
      () => s.stats().rasterizations === 2 && changes.mock.calls.length > 0,
    );
    expect(s.stats().cacheEntries).toBe(2);
    // Same bucket again: no further rasterization.
    sharp.drawAsset("sym", BOX);
    await new Promise((r) => requestAnimationFrame(r));
    expect(s.stats().rasterizations).toBe(2);
  });

  it("raster images (PNG) work too", async () => {
    const src = canvas(8, 4);
    src.ctx.fillStyle = "#00ff00";
    src.ctx.fillRect(0, 0, 8, 4);
    const blob = await new Promise<Blob>((r) =>
      src.c.toBlob((b) => r(b as Blob), "image/png"),
    );
    const s = service({ resolve: async () => ({ kind: "blob", blob }) });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    await until(() => d.drawAsset("png", BOX) === "drawn");
    const px = ctx.getImageData(20, 10, 1, 1).data;
    expect([px[0], px[1], px[2], px[3]]).toEqual([0, 255, 0, 255]);
  });

  it("budget bounds the cache and dispose releases everything", async () => {
    // Budget fits one 40x20 bitmap (3200 bytes) but not two buckets of it.
    const s = service({ resolve: async () => red, budgetBytes: 4000 });
    const { ctx } = canvas();
    await until(() => s.drawer(ctx, 1).drawAsset("sym", BOX) === "drawn");
    s.drawer(ctx, 2).drawAsset("sym", BOX);
    await until(() => s.stats().rasterizations === 2);
    await until(() => s.stats().cacheEntries === 1);
    expect(s.stats().cacheBytes).toBeLessThanOrEqual(80 * 40 * 4);
    expect(s.stats().sourceBytes).toBe(RED_SOURCE_BYTES);
    s.dispose();
    expect(s.stats().cacheEntries).toBe(0);
    expect(s.stats().cacheBytes).toBe(0);
    expect(s.drawer(ctx, 1).drawAsset("sym", BOX)).toBe("failed");
  });

  it("decoded sources count against the budget; an asset not drawn lately is released whole", async () => {
    // Each asset costs its source text plus 3200 (bucket). The budget holds one asset and
    // half a source, so evicting a's bitmap alone cannot make room for b.
    const s = service({
      resolve: async () => red,
      budgetBytes: 1.5 * RED_SOURCE_BYTES + 3200,
    });
    const { ctx } = canvas();
    const draw = (ref: string): boolean => {
      const drawn = s.drawer(ctx, 1).drawAsset(ref, BOX) === "drawn";
      s.endFrame();
      return drawn;
    };
    await until(() => draw("a"));
    expect(s.stats().sourceBytes).toBe(RED_SOURCE_BYTES);
    s.endFrame();
    s.endFrame();
    await until(() => draw("b"));
    // "a" was drawn in neither of the last two frames: bucket and source both went.
    expect(s.status("a")).toBe("unrequested");
    expect(s.status("b")).toBe("ready");
    expect(s.stats().sourceBytes).toBe(RED_SOURCE_BYTES);
    expect(s.stats().cacheEntries).toBe(1);
  });

  it("an SVG declaring a huge size counts by its text and evicts nothing else", async () => {
    const huge = {
      kind: "svg",
      text: solidSvg(30000, 30000, "#00ff00"),
    } as const;
    const s = service({
      resolve: async (ref) => (ref === "huge" ? huge : red),
    });
    const { ctx } = canvas();
    const draw = (ref: string, box = BOX): boolean => {
      const drawn = s.drawer(ctx, 1).drawAsset(ref, box) === "drawn";
      s.endFrame();
      return drawn;
    };
    await until(() => draw("red"));
    await until(() => draw("huge"));
    const hugeText = screenSvg(huge.text);
    expect(hugeText.ok).toBe(true);
    const expected =
      RED_SOURCE_BYTES + (hugeText.ok ? hugeText.value.text.length * 2 : 0);
    expect(s.stats().sourceBytes).toBe(expected);
    expect(s.stats().overBudget).toBe(false);
    expect(s.status("red")).toBe("ready");
  });

  it("asset load fails: failed once, not retried per frame, retry is explicit", async () => {
    const resolve = vi.fn(async () => {
      throw new Error("404");
    });
    const s = service({ resolve });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    d.drawAsset("gone", BOX);
    await until(() => s.status("gone") === "failed");
    for (let i = 0; i < 50; i++)
      expect(d.drawAsset("gone", BOX)).toBe("failed");
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(s.diagnostics()).toEqual([
      { ref: "gone", code: "resolve-failed", message: "404" },
    ]);
    s.retry("gone");
    d.drawAsset("gone", BOX);
    await until(() => resolve.mock.calls.length === 2);
  });

  it("replacing the resolver makes failed assets eligible again", async () => {
    const s = service({ resolve: async () => Promise.reject(new Error("x")) });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    d.drawAsset("a", BOX);
    await until(() => s.status("a") === "failed");
    s.setResolver(async () => red);
    await until(() => d.drawAsset("a", BOX) === "drawn");
    expect(s.diagnostics()).toEqual([]);
  });

  it("active SVG content is rejected: failed with an unsafe diagnostic", async () => {
    const evil = `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>alert(1)</script></svg>`;
    const s = service({ resolve: async () => ({ kind: "svg", text: evil }) });
    const { ctx } = canvas();
    const d = s.drawer(ctx, 1);
    d.drawAsset("evil", BOX);
    await until(() => s.status("evil") === "failed");
    expect(s.diagnostics()[0]?.code).toBe("unsafe");
    expect(d.drawAsset("evil", BOX)).toBe("failed");
  });

  it.each(["image/svg+xml;charset=utf-8", "IMAGE/SVG+XML"])(
    "a blob of type %s is screened as SVG",
    async (type) => {
      const evil = `<svg xmlns="http://www.w3.org/2000/svg" width="4" height="4"><script>alert(1)</script></svg>`;
      const s = service({
        resolve: async () => ({
          kind: "blob",
          blob: new Blob([evil], { type }),
        }),
      });
      const { ctx } = canvas();
      s.drawer(ctx, 1).drawAsset("evil", BOX);
      await until(() => s.status("evil") === "failed");
      expect(s.diagnostics()[0]?.code).toBe("unsafe");
    },
  );
});

describe("tinted monochrome icons", () => {
  const glyph = {
    kind: "svg",
    text: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="currentColor"/></svg>',
  } as const;
  const pixel = (ctx: CanvasRenderingContext2D): number[] => [
    ...ctx.getImageData(20, 10, 1, 1).data,
  ];

  it("two tints are two images from one resolver call; no tint draws as before", async () => {
    const resolve = vi.fn(async () => glyph);
    const s = service({ resolve });
    const light = canvas();
    const dark = canvas();
    const plain = canvas();
    await until(
      () => s.drawer(light.ctx, 1).drawAsset("g", BOX, "#ff0000") === "drawn",
    );
    await until(
      () =>
        s.drawer(dark.ctx, 1).drawAsset("g", BOX, "rgb(0, 0, 255)") === "drawn",
    );
    await until(() => s.drawer(plain.ctx, 1).drawAsset("g", BOX) === "drawn");
    expect(pixel(light.ctx)).toEqual([255, 0, 0, 255]);
    expect(pixel(dark.ctx)).toEqual([0, 0, 255, 255]);
    // An image cannot inherit a colour: untinted currentColor is black.
    expect(pixel(plain.ctx)).toEqual([0, 0, 0, 255]);
    expect(resolve).toHaveBeenCalledTimes(1);
    expect(s.status("g", "#ff0000")).toBe("ready");
    expect(s.status("g", "#00ff00")).toBe("unrequested");
  });

  it("an unsafe tint draws the asset untinted", async () => {
    const s = service({ resolve: async () => glyph });
    const { ctx } = canvas();
    await until(
      () => s.drawer(ctx, 1).drawAsset("g", BOX, 'red;" onload="x') === "drawn",
    );
    expect(pixel(ctx)).toEqual([0, 0, 0, 255]);
    expect(s.status("g")).toBe("ready");
    expect(s.diagnostics()).toEqual([]);
  });

  it("a raster image ignores the tint", async () => {
    const src = canvas(8, 4);
    src.ctx.fillStyle = "#00ff00";
    src.ctx.fillRect(0, 0, 8, 4);
    const blob = await new Promise<Blob>((r) =>
      src.c.toBlob((b) => r(b as Blob), "image/png"),
    );
    const s = service({ resolve: async () => ({ kind: "blob", blob }) });
    const { ctx } = canvas();
    await until(
      () => s.drawer(ctx, 1).drawAsset("png", BOX, "#ff0000") === "drawn",
    );
    expect(pixel(ctx)).toEqual([0, 255, 0, 255]);
  });
});
