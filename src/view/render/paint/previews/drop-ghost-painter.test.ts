import { describe, expect, it } from "vitest";
import type { Rect } from "../../../../core/index.js";
import type { AssetDrawer } from "../../assets/asset-types.js";
import { createPaintFrame } from "../../primitives/frame.js";
import { DEFAULT_THEME } from "../../theme/tokens.js";
import { paintDropGhost } from "./drop-ghost-painter.js";

/** Records what the painter draws: the stroke colours, the texts and the icon requests. */
function record(
  ghost: Parameters<typeof paintDropGhost>[3],
  theme = DEFAULT_THEME,
) {
  const strokes: unknown[] = [];
  const texts: string[] = [];
  const icons: { asset: string; tint: string | undefined }[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "stroke") return () => strokes.push(t.strokeStyle);
      if (k === "fillText") return (text: string) => texts.push(text);
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const assets: AssetDrawer = {
    drawAsset(asset, _rect, tint) {
      icons.push({ asset, tint });
      return "drawn";
    },
  };
  const frame = createPaintFrame(
    { width: 400, height: 300, dpr: 1 },
    { zoom: 1, panX: 0, panY: 0 },
    theme,
  );
  paintDropGhost(ctx, frame, assets, ghost);
  return { strokes, texts, icons };
}

const rect = { x: 10, y: 20, w: 60, h: 40 } as Rect<"world">;

describe("the drop ghost", () => {
  it("draws the title below the box and the icon in the item's tint", () => {
    const seen = record({
      rect,
      title: "Pump",
      icon: { asset: "pump.svg", tint: "#ff0000" },
      refused: false,
    });
    expect(seen.texts).toEqual(["Pump"]);
    expect(seen.icons).toEqual([{ asset: "pump.svg", tint: "#ff0000" }]);
    expect(seen.strokes).toEqual([DEFAULT_THEME.nodeStroke]);
  });

  it("an icon without a tint takes the theme's icon colour", () => {
    const seen = record({ rect, icon: { asset: "pump.svg" }, refused: false });
    expect(seen.icons).toEqual([
      { asset: "pump.svg", tint: DEFAULT_THEME.textColor },
    ]);
    expect(seen.texts).toEqual([]);
  });

  it("a refused drop is outlined in the theme's error colour", () => {
    const seen = record({ rect, title: "Pump", refused: true });
    expect(seen.strokes).toEqual([DEFAULT_THEME.errorColor]);
  });
});
