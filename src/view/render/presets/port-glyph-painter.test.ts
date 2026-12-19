import { describe, expect, it } from "vitest";
import { detailPolicy } from "../paint/level-of-detail.js";
import type { PortGlyphInput } from "../registries/painter-types.js";
import { resolvePortStyle } from "../theme/resolve-style.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { createPortGlyphPainter } from "./port-glyph-painter.js";

interface Seen {
  arcs: number[];
  labels: { x: number; y: number; font: unknown; align: unknown }[];
  turns: number[];
}

function paint(
  hovered: boolean,
  turned: {
    normal: { x: number; y: number };
    text: { x: number; y: number };
  } = {
    normal: { x: -1, y: 0 },
    text: { x: 1, y: 0 },
  },
): Seen {
  const seen: Seen = { arcs: [], labels: [], turns: [] };
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (_x: number, _y: number, r: number) => seen.arcs.push(r);
      if (k === "fillText")
        return (_s: string, x: number, y: number) =>
          seen.labels.push({ x, y, font: t.font, align: t.textAlign });
      if (k === "rotate") return (a: number) => seen.turns.push(a);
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
    normal: turned.normal,
    textDirection: turned.text,
    style: resolvePortStyle(DEFAULT_THEME, { type: "t", id: "p" }, undefined),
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

  it("on a node turned a quarter, a label on the top edge runs down into the node like its title, not across", () => {
    const seen = paint(false, {
      normal: { x: 0, y: -1 },
      text: { x: 0, y: 1 },
    });
    // Turned by a quarter, then back: drawn from the port inwards, starting at its edge.
    expect(seen.turns[0]).toBeCloseTo(Math.PI / 2);
    expect(seen.turns[1]).toBeCloseTo(-Math.PI / 2);
    expect(seen.labels[0]?.align).toBe("left");
  });

  it("on an unturned node a label is drawn straight, with no rotation", () => {
    expect(paint(false).turns).toEqual([]);
  });
});
