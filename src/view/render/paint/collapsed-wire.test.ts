import { describe, expect, it } from "vitest";
import {
  type ConnectionRouter,
  connectionId,
  createBezierRouter,
  createGeometryScene,
  createOrthogonalRouter,
  createRouterRegistry,
  createStraightRouter,
  nodeId,
  pathBounds,
} from "../../../core/index.js";
import {
  buildModel,
  type ConnSpec,
  type NodeSpec,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import { testFrame } from "../../test-support.js";
import { createAssetService } from "../assets/asset-service.js";
import type {
  PortGlyphInput,
  PortGlyphPainter,
} from "../registries/painter-types.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME, mergeTheme } from "../theme/tokens.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_ITEM_STATE,
  paintScene,
} from "./scene-layer.js";

const MARK = "#ff8800";
const PORT = "#00ff00";
const THEME = mergeTheme(DEFAULT_THEME, {
  portFill: PORT,
  connectionColor: MARK,
  selectionColor: "#0000ff",
});

/** aR lies on bL at (20, 0). */
const TOUCHING = [twoPortNode("a", 0, 0), twoPortNode("b", 40, 0)];
const WIRE: ConnSpec = ["w", "a", "aR", "b", "bL"];

/** A circle, or a square of half side `r`. */
interface Arc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
  readonly square?: true;
  readonly how: "fill" | "stroke";
  readonly color: unknown;
}

/** A context that records each circle and square with the colour it is filled or stroked with. */
function recorder() {
  const arcs: Arc[] = [];
  const log: string[] = [];
  let path: Omit<Arc, "how" | "color">[] = [];
  const props: Record<string | symbol, unknown> = {};
  const end = (how: Arc["how"]) => () => {
    const color = how === "fill" ? props.fillStyle : props.strokeStyle;
    for (const a of path) arcs.push({ ...a, how, color });
    if (path.length > 0) log.push(`${how} ${String(color)}`);
  };
  const methods: Record<string | symbol, unknown> = {
    beginPath: () => {
      path = [];
    },
    arc: (x: number, y: number, r: number) => path.push({ x, y, r }),
    roundRect: (x: number, y: number, w: number) =>
      path.push({ x: x + w / 2, y: y + w / 2, r: w / 2, square: true }),
    fill: end("fill"),
    stroke: end("stroke"),
  };
  const ctx = new Proxy(props, {
    get: (t, k) => methods[k] ?? (k in t ? t[k] : () => undefined),
    set: (t, k, v) => {
      t[k] = v;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, arcs, log };
}

function setup(
  nodes: readonly NodeSpec[] = TOUCHING,
  conns: readonly ConnSpec[] = [WIRE],
  router: ConnectionRouter = createBezierRouter(),
  glyph?: PortGlyphPainter,
) {
  const model = buildModel(nodes, conns);
  const scene = createGeometryScene(model, {
    routers: createRouterRegistry({ default: router }),
  });
  const painted: string[] = [];
  const painters = createPainterRegistries();
  painters.connections.replace("default", {
    paint: (_c, input) => void painted.push(input.connection.id),
  });
  if (glyph)
    for (const { type } of model.reader.ports())
      painters.portGlyphs.replace(type, glyph);
  const faults: unknown[] = [];
  for (const c of model.reader.connections())
    painters.connections.replace(c.kind, {
      paint: (_c, input) => void painted.push(input.connection.id),
    });
  const paint = (
    zoom = 1,
    selected: string | undefined = undefined,
    theme = THEME,
  ) => {
    painted.length = 0;
    const rec = recorder();
    paintScene(
      rec.ctx,
      {
        reader: model.reader,
        scene,
        painters,
        zOrder: DEFAULT_Z_ORDER,
        state: { ...EMPTY_ITEM_STATE, isSelected: (id) => id === selected },
        assets: createAssetService(),
        fault: (error) => void faults.push(error),
      },
      testFrame({ zoom, panX: 400, panY: 300 }, theme),
    );
    return {
      ...rec,
      marks: rec.arcs.filter((a) => a.how === "fill" && a.color === MARK),
      rings: rec.arcs.filter(
        (a) => a.how === "stroke" && a.color === THEME.selectionColor,
      ),
      painted: [...painted],
    };
  };
  return { model, scene, paint, faults };
}

describe("collapsed wire: what a router gives two coinciding ends", () => {
  it("a curve has length between them while a line and an orthogonal route have none, so only the ends decide", () => {
    const sizes = [
      createBezierRouter(),
      createStraightRouter(),
      createOrthogonalRouter(),
    ].map((router) => {
      const { scene } = setup(TOUCHING, [WIRE], router);
      const path = scene.connection(connectionId("w"))?.path;
      if (!path) throw new Error("no path");
      expect(path.p0).toEqual(path.p1);
      const b = pathBounds(path);
      return Math.max(b.w, b.h);
    });
    expect(sizes[0]).toBeGreaterThan(5);
    expect(sizes[1]).toBe(0);
    expect(sizes[2]).toBe(0);
  });
});

describe("collapsed wire", () => {
  it("asks no painter, a custom one included, to draw it, and draws a mark at the anchor in the colour of its kind", () => {
    const { model, paint } = setup();
    const r = paint();
    expect(r.painted).toEqual([]);
    // The glyph of each of the two ports, one over the other.
    const disc = { x: 20, y: 0, r: THEME.portRadius, how: "fill", color: MARK };
    expect(r.marks).toEqual([disc, disc]);
    expect(model.reader.connections()).toHaveLength(1);
  });

  it("two touching ports without a connection get no mark", () => {
    const r = setup(TOUCHING, []).paint();
    expect(r.marks).toEqual([]);
  });

  it("the wire is back and the mark gone once a node is moved away", () => {
    const { model, paint } = setup();
    model.moveNodes([{ node: nodeId("b"), position: { x: 140, y: 0 } }]);
    const r = paint();
    expect(r.painted).toEqual(["w"]);
    expect(r.marks).toEqual([]);
  });

  it("the mark lies over both ports and under a node stacked on top", () => {
    const cover = { ...twoPortNode("top", 20, 0), type: "cover", z: 5 };
    const { paint } = setup([...TOUCHING, cover]);
    const { log } = paint();
    const at = log.indexOf(`fill ${MARK}`);
    const ports = log
      .map((l, i) => (l.includes(PORT) ? i : -1))
      .filter((i) => i >= 0);
    // Two ports each for a and b come before the mark, the covering node's after it.
    expect(ports.filter((i) => i < at)).toHaveLength(4);
    expect(ports.filter((i) => i > at)).toHaveLength(2);
  });

  it("is drawn without a wire at the overview level too", () => {
    const strokes = (conns: readonly ConnSpec[]) =>
      setup(TOUCHING, conns).paint(0.1);
    expect(strokes([WIRE]).log).toEqual(strokes([]).log);
  });

  it("has no mark where ports are hidden", () => {
    const { paint } = setup();
    expect(paint(THEME.lodHidePortsBelow).marks).toHaveLength(2);
    expect(paint(THEME.lodHidePortsBelow * 0.9).marks).toEqual([]);
  });
});

describe("collapsed wire with an app's own port glyph", () => {
  it("the mark is the glyph of both ports, as connected, filled with the colour of the wire", () => {
    const calls: PortGlyphInput[] = [];
    const { paint } = setup(TOUCHING, [WIRE], undefined, {
      paint: (_c, input) => void calls.push(input),
    });
    const { arcs } = paint();
    const marks = calls.filter((c) => c.style.portFill === MARK);
    expect(marks.map((c) => c.port.id)).toEqual(["aR", "bL"]);
    for (const c of marks) {
      expect(c).toMatchObject({ connected: true, position: { x: 20, y: 0 } });
      expect(c.detail.secondaryLabels).toBe(false);
    }
    // No round dot of the view's own over the glyph.
    expect(arcs.filter((a) => !a.square)).toEqual([]);
  });

  it("a glyph that throws is reported and the rest of the scene is drawn", () => {
    const { paint, faults } = setup(TOUCHING, [WIRE], undefined, {
      paint: (_c, { style }) => {
        if (style.portFill === MARK) throw new Error("glyph");
      },
    });
    expect(paint(1, "w").rings).toHaveLength(1);
    expect(faults).toHaveLength(2);
  });
});

describe("zero-length connections stay addressable", () => {
  it("a selected one shows an outline around its mark", () => {
    const r = setup().paint(1, "w");
    expect(r.painted).toEqual([]);
    expect(r.marks).toHaveLength(2);
    const [ring] = r.rings;
    expect(r.rings).toHaveLength(1);
    expect(ring).toMatchObject({ x: 20, y: 0 });
    expect(ring?.r).toBeGreaterThan(THEME.portRadius);
  });

  it("the outline has the shape and size of the larger port", () => {
    const theme = mergeTheme(THEME, {
      portOverrides: { bL: { portShape: "square", portRadius: 9 } },
    });
    expect(setup().paint(1, "w", theme).rings).toMatchObject([
      { x: 20, y: 0, r: 9 + THEME.selectionWidth, square: true },
    ]);
  });

  it("the outline stays where ports and the mark are hidden", () => {
    const { paint } = setup();
    for (const zoom of [THEME.lodHidePortsBelow * 0.9, 0.1]) {
      const r = paint(zoom, "w");
      expect(r.marks).toEqual([]);
      expect(r.rings).toHaveLength(1);
    }
  });
});
