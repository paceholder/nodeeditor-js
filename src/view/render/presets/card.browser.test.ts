/// <reference types="@vitest/browser-playwright" />
import { afterEach, describe, expect, it, vi } from "vitest";
import { mkNode, mkPort } from "../../../core/data/model/test-helpers.js";
import {
  createCardGeometry,
  createGeometryRegistry,
  createGeometryScene,
  createGraphModel,
  nodeId,
  portId,
} from "../../../core/index.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
} from "../../browser-support.js";
import { mouse } from "../../interact/input/input-test-support.js";
import { mountView } from "../../mount-view.js";
import { createPainterRegistries } from "../registries/painters.js";
import { createCardPainter } from "./card-painter.js";
import { createPortGlyphPainter } from "./port-glyph-painter.js";

const cleanup = cleanupScope();
afterEach(() => vi.restoreAllMocks());

function setup(zoom = 1) {
  const model = createGraphModel();
  const ports = [
    mkPort("in1", "card", { label: "in A" }),
    mkPort("in2", "card", { label: "in B" }),
    mkPort("out", "card", { label: "result" }),
  ];
  const r = model.submit({
    ops: [
      {
        op: "add",
        entity: "node",
        record: mkNode("card", {
          type: "card",
          position: { x: 150, y: 100 },
          size: { width: 160, height: 90 },
          title: "Adder",
          payload: { subtitle: "sum" },
          ports: ports.map((p) => p.id),
        }),
      },
      ...ports.map((record) => ({
        op: "add" as const,
        entity: "port" as const,
        record,
      })),
    ],
  });
  expect(r.status).toBe("accepted");
  const geometry = createGeometryRegistry();
  geometry.register("card", createCardGeometry());
  const scene = createGeometryScene(model, { registry: geometry });
  cleanup(() => scene.dispose());
  const painters = createPainterRegistries();
  painters.nodes.replace("card", createCardPainter());
  painters.portGlyphs.replace("k", createPortGlyphPainter());
  const view = mountView(makeHost(300, 200), {
    model,
    geometry,
    painters,
    initialViewport: { zoom, panX: 150 * (1 - zoom), panY: 100 * (1 - zoom) },
  });
  cleanup(() => view.dispose());
  return { view, scene, model };
}

describe("card preset", () => {
  it("card with labeled ports: title and labels painted, ports pickable", async () => {
    const texts: string[] = [];
    const real = CanvasRenderingContext2D.prototype.fillText;
    vi.spyOn(CanvasRenderingContext2D.prototype, "fillText").mockImplementation(
      function (this: CanvasRenderingContext2D, ...args) {
        texts.push(args[0]);
        return real.apply(this, args);
      },
    );
    const { view, scene } = setup();
    await frames(5);
    expect(texts).toEqual(
      expect.arrayContaining(["Adder", "sum", "in A", "in B", "result"]),
    );
    // Title bar is drawn (opaque) and the body below it too.
    expect(pixelAt(view.canvases.scene, 150, 62)[3]).toBe(255);
    expect(pixelAt(view.canvases.scene, 150, 130)[3]).toBe(255);

    const box = view.element.getBoundingClientRect();
    const anchors = scene.node(nodeId("card"))?.anchors ?? [];
    expect(anchors).toHaveLength(3);
    for (const a of anchors) {
      const hits = view.pick(box.left + a.position.x, box.top + a.position.y);
      expect(hits[0]).toMatchObject({ kind: "port", portId: a.portId });
    }
    expect(anchors.map((a) => a.portId)).toEqual(
      ["in1", "in2", "out"].map(portId),
    );
  });

  it("port labels and the secondary label hide at reduced detail, the title stays", async () => {
    const texts: string[] = [];
    const real = CanvasRenderingContext2D.prototype.fillText;
    vi.spyOn(CanvasRenderingContext2D.prototype, "fillText").mockImplementation(
      function (this: CanvasRenderingContext2D, ...args) {
        texts.push(args[0]);
        return real.apply(this, args);
      },
    );
    setup(0.4);
    await frames(5);
    expect(texts).toContain("Adder");
    expect(texts).not.toContain("in A");
    expect(texts).not.toContain("sum");
  });

  it("the header is its own tint closed by a divider, and a hovered card's border is brighter", async () => {
    const { view } = setup();
    view.setTheme({
      nodeFill: "#0000ff",
      nodeHeaderFill: "#ff0000",
      nodeDividerColor: "#00ff00",
      nodeStroke: "#808080",
      nodeHoverStroke: "#ffff00",
      nodeShadowColor: "transparent",
    });
    await frames(2);
    const rgb = (x: number, y: number) =>
      pixelAt(view.canvases.scene, x, y).slice(0, 3);
    // The card spans x 70..230 and y 55..145; its title bar is 28 high.
    expect(rgb(150, 60)).toEqual([255, 0, 0]);
    expect(
      Math.max(rgb(150, 82)[1] ?? 0, rgb(150, 83)[1] ?? 0),
    ).toBeGreaterThan(100);
    expect(rgb(150, 130)).toEqual([0, 0, 255]);
    // The border is a line on a pixel edge: browsers round its colour a step apart.
    const near = (got: number[], want: number[]) => {
      for (const [i, v] of want.entries())
        expect(Math.abs((got[i] ?? 0) - v)).toBeLessThanOrEqual(3);
    };
    near(rgb(69, 130), [128, 128, 128]);
    mouse(view).move(150, 130);
    await frames(2);
    near(rgb(69, 130), [255, 255, 0]);
  });

  it("unset header, divider and hover colours are derived from the fill, border and text colours", async () => {
    const { view } = setup();
    view.setTheme({
      nodeFill: "#000000",
      nodeStroke: "#000080",
      textColor: "#ffffff",
      nodeShadowColor: "transparent",
    });
    await frames(2);
    const rgb = (x: number, y: number) =>
      pixelAt(view.canvases.scene, x, y).slice(0, 3);
    // The header is the black fill tinted a little towards white; the body stays black.
    const header = rgb(150, 60)[0] ?? 0;
    expect(header).toBeGreaterThan(0);
    expect(header).toBeLessThan(40);
    expect(rgb(150, 130)).toEqual([0, 0, 0]);
    // Hovered, the navy border moves towards white.
    const before = rgb(69, 130);
    mouse(view).move(150, 130);
    await frames(2);
    const after = rgb(69, 130);
    expect(after[0] ?? 0).toBeGreaterThan((before[0] ?? 0) + 60);
    expect(after[2] ?? 0).toBeGreaterThan(before[2] ?? 0);
  });

  it("a card casts a soft shadow below it at full detail", async () => {
    const { view } = setup();
    view.setTheme({ nodeShadowColor: "#ff0000", backgroundColor: "#000000" });
    await frames(2);
    // Just under the bottom edge (y 145): a faint red, fading further down.
    const a = (y: number) => pixelAt(view.canvases.scene, 150, y)[3] ?? 0;
    expect(a(148)).toBeGreaterThan(0);
    expect(a(156)).toBeLessThan(a(148));
  });
});
