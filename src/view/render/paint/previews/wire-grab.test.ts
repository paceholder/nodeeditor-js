import { describe, expect, it } from "vitest";
import {
  createBezierRouter,
  type PathGeometry,
  type Point,
  pathPointAt,
  portId,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { createPaintFrame } from "../../primitives/frame.js";
import {
  DEFAULT_THEME,
  mergeTheme,
  type ThemeTokens,
} from "../../theme/tokens.js";
import { EMPTY_ITEM_STATE } from "../scene-layer.js";
import { createWireGrabPainter, type WireGrabCue } from "./wire-grab.js";

const path: PathGeometry = createBezierRouter().route({
  first: { position: { x: 0, y: 0 }, normal: { x: 1, y: 0 }, body: undefined },
  second: {
    position: { x: 400, y: 0 },
    normal: { x: -1, y: 0 },
    body: undefined,
  },
  constraints: [],
}).path;

const { reader } = buildModel([twoPortNode("a", 0, 0)]);

const theme: ThemeTokens = {
  ...DEFAULT_THEME,
  connectionColor: "#334455",
  backgroundColor: "#ffffff",
};

function cueAt(t: number): WireGrabCue {
  return {
    path,
    connection: "c1",
    kind: "default",
    end: "first",
    port: portId("aR"),
    at: pathPointAt(path, t) as Point<"world">,
    t,
  };
}

interface Seen {
  readonly arcs: { x: number; y: number; r: number }[];
  readonly strokes: {
    color: unknown;
    dash: unknown;
    arcs: number;
    width: unknown;
  }[];
  /** The points the faded part is traced through. */
  readonly traced: { x: number; y: number }[];
  readonly fills: unknown[];
  readonly squares: { x: number; y: number; side: number }[];
}

function paint(
  cue: WireGrabCue | undefined,
  themed: ThemeTokens = theme,
  zoom = 1,
) {
  const seen: Seen = {
    arcs: [],
    strokes: [],
    traced: [],
    fills: [],
    squares: [],
  };
  let dash: unknown = [];
  const state: Record<string, unknown> = {};
  const ctx = new Proxy(state, {
    get: (t, k) => {
      if (k === "arc")
        return (x: number, y: number, r: number) => seen.arcs.push({ x, y, r });
      if (k === "roundRect")
        return (x: number, y: number, side: number) =>
          seen.squares.push({ x, y, side });
      if (k === "moveTo" || k === "lineTo")
        return (x: number, y: number) => seen.traced.push({ x, y });
      if (k === "fill") return () => seen.fills.push(t.fillStyle);
      if (k === "setLineDash")
        return (d: unknown) => {
          dash = d;
        };
      if (k === "stroke")
        return () =>
          seen.strokes.push({
            color: t.strokeStyle,
            dash,
            arcs: seen.arcs.length,
            width: t.lineWidth,
          });
      if (typeof k === "string" && !(k in t)) return () => undefined;
      return t[k as string];
    },
    set: (t, k, v) => {
      t[k as string] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const frame = createPaintFrame(
    { width: 500, height: 100, dpr: 1 },
    { zoom, panX: 0, panY: 0 },
    themed,
  );
  createWireGrabPainter({
    cue: () => cue,
    preview: () => null,
    reader: () => reader,
  }).paint(ctx, frame, EMPTY_ITEM_STATE);
  return seen;
}

describe("the grab point of a wire that can be pulled off", () => {
  it("the point is on the path nearest the pointer, drawn like a port", () => {
    for (const t of [0.05, 0.2]) {
      const seen = paint(cueAt(t));
      const where = pathPointAt(path, t);
      // The port's cut-out first, then the point.
      expect(seen.arcs).toHaveLength(2);
      expect(seen.arcs[1]?.x).toBeCloseTo(where.x, 6);
      expect(seen.arcs[1]?.y).toBeCloseTo(where.y, 6);
      expect(seen.arcs[1]?.r).toBe(theme.portRadius);
      // A solid disc of the port's colour (the node's border colour by default), no ring.
      expect(seen.fills).toEqual([theme.portFill ?? theme.nodeStroke]);
    }
  });

  it("the wire is faded right up to the port's edge, with the port itself cut out", () => {
    const seen = paint(cueAt(0.2));
    const where = pathPointAt(path, 0.2);
    const port = pathPointAt(path, 0);
    // The cut-out is the port's disc; the faded stroke starts inside it, so no gap is left.
    expect(seen.arcs[0]).toEqual({ x: port.x, y: port.y, r: theme.portRadius });
    const start = seen.traced[0];
    expect(
      Math.hypot((start?.x ?? 0) - port.x, (start?.y ?? 0) - port.y),
    ).toBeLessThan(theme.portRadius);
    expect(seen.traced.at(-1)?.x).toBeCloseTo(where.x, 6);
  });

  it("the fade is wide enough to cover a selected wire's outline", () => {
    const fade = paint(cueAt(0.2)).strokes[0];
    expect(fade?.color).toBe(theme.backgroundColor);
    expect(fade?.width).toBeGreaterThan(
      theme.connectionWidth + 2 * theme.selectionWidth,
    );
  });

  it("the point is solid when the theme draws wires dashed", () => {
    const dashed = { ...theme, connectionDash: [8, 4] } as ThemeTokens;
    expect(paint(cueAt(0.2), dashed).strokes.at(-1)?.dash).toEqual([]);
  });

  it("the point is as wide as the wire at least", () => {
    const wide = paint(cueAt(0.2), { ...theme, connectionWidth: 6 });
    expect(wide.arcs.at(-1)?.r).toBe(6);
  });

  it("takes the shape, size and colour of the port the end would leave", () => {
    const square = { portShape: "square", portRadius: 6, portFill: "#00aa00" };
    const seen = paint(
      cueAt(0.2),
      mergeTheme(theme, { portOverrides: { aR: square as object } }),
    );
    const port = pathPointAt(path, 0);
    expect(seen.arcs).toEqual([]);
    // The cut-out around the port, then the point.
    expect(seen.squares).toHaveLength(2);
    expect(seen.squares[0]).toEqual({ x: port.x - 6, y: port.y - 6, side: 12 });
    expect(seen.fills).toEqual(["#00aa00"]);
  });

  it("the cut-out and the point follow the zoom as the port does", () => {
    for (const zoom of [2, 4])
      expect(paint(cueAt(0.2), theme, zoom).arcs.map((a) => a.r)).toEqual([
        theme.portRadius,
        theme.portRadius,
      ]);
  });

  it("takes what the port inherits from its node", () => {
    const own = { portRadius: 7, portFill: "#00aa00" };
    const seen = paint(
      cueAt(0.2),
      mergeTheme(theme, { nodeOverrides: { a: own } }),
    );
    expect(seen.arcs.map((a) => a.r)).toEqual([7, 7]);
    expect(seen.fills).toEqual(["#00aa00"]);
  });

  it("nothing is drawn when the cue is gone", () => {
    const seen = paint(undefined);
    expect(seen.arcs).toHaveLength(0);
    expect(seen.strokes).toHaveLength(0);
  });
});
