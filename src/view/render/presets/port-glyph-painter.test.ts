import { describe, expect, it } from "vitest";
import { detailPolicy } from "../paint/level-of-detail.js";
import type { PortGlyphInput } from "../registries/painter-types.js";
import { resolveStyle } from "../theme/resolve-style.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { createPortGlyphPainter } from "./port-glyph-painter.js";

interface Seen {
  arcs: number[];
  labels: { x: number; y: number; font: unknown }[];
}

function paint(hovered: boolean): Seen {
  const seen: Seen = { arcs: [], labels: [] };
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (_x: number, _y: number, r: number) => seen.arcs.push(r);
      if (k === "fillText")
        return (_s: string, x: number, y: number) =>
          seen.labels.push({ x, y, font: t.font });
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const input = {
    port: { id: "p", node: "n", type: "t", label: "in" },
    position: { x: 100, y: 50 },
    normal: { x: -1, y: 0 },
    style: resolveStyle(DEFAULT_THEME, { type: "t", id: "p" }),
    detail: detailPolicy(1, DEFAULT_THEME),
    unit: 1,
    unconfirmed: false,
    connected: true,
    hovered,
  } as unknown as PortGlyphInput;
  createPortGlyphPainter().paint(ctx, input);
  return seen;
}

describe("The built-in port glyph under the pointer", () => {
  it("draws its hovered state itself, so the view does not scale it", () => {
    expect(createPortGlyphPainter().drawsHover).toBe(true);
  });

  it("grows the mark by 1.4 and leaves the label's size and place as they are", () => {
    const rest = paint(false);
    const hover = paint(true);
    expect(hover.arcs[0]).toBeCloseTo((rest.arcs[0] ?? 0) * 1.4);
    expect(hover.labels).toEqual(rest.labels);
    expect(hover.labels).toHaveLength(1);
  });
});
