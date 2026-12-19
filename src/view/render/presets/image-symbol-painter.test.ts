import { describe, expect, it } from "vitest";
import { mkNode } from "../../../core/data/model/test-helpers.js";
import type { NodePaintInput } from "../registries/painter-types.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { createImageSymbolPainter } from "./image-symbol-painter.js";

/** A context that records text calls with the stroke and fill colours in effect. */
function recorder() {
  const calls: { name: string; colour: unknown; width?: unknown }[] = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get(t, k) {
      if (k === "getTransform")
        return () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
      if (k === "strokeText")
        return () =>
          calls.push({
            name: "strokeText",
            colour: t.strokeStyle,
            width: t.lineWidth,
          });
      if (k === "fillText")
        return () => calls.push({ name: "fillText", colour: t.fillStyle });
      return k in t ? t[k as string] : () => {};
    },
    set(t, k, v) {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, calls };
}

describe("Labels under symbols stay readable", () => {
  it("the label is outlined in the canvas colour, 4 units wide, before it is filled", () => {
    const { ctx, calls } = recorder();
    const input = {
      node: mkNode("n", { title: "Pump" }),
      bounds: { x: -20, y: -20, w: 40, h: 40 },
      style: { ...DEFAULT_THEME, backgroundColor: "#123456" },
      detail: {
        level: "full",
        title: true,
        secondaryLabels: true,
        selection: true,
      },
      unit: 1,
      assets: { drawAsset: () => "drawn" },
      state: {
        selected: false,
        hovered: false,
        unconfirmed: false,
        blocked: false,
      },
    } as unknown as NodePaintInput;
    createImageSymbolPainter({ assetOf: () => "pump" }).paint(ctx, input);
    expect(calls).toEqual([
      { name: "strokeText", colour: "#123456", width: 4 },
      { name: "fillText", colour: DEFAULT_THEME.textColor },
    ]);
  });
});
