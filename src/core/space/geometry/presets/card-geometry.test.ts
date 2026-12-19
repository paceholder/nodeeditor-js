import { describe, expect, it } from "vitest";
import { mkNode, mkPort } from "../../../data/model/test-helpers.js";
import type { NodeView } from "../node-geometry.js";
import { rectContainsRect } from "../rect.js";
import { shapeBounds } from "../shapes.js";
import { type CardSideOf, createCardGeometry } from "./card-geometry.js";

const card: NodeView = {
  node: mkNode("n1", { size: { width: 100, height: 80 } }),
  ports: [mkPort("p1", "n1"), mkPort("p2", "n1"), mkPort("p3", "n1")],
};

describe("card port rows: default anchors come from model order", () => {
  it("Unplaced ports alternate: the first and third on the left, the second on the right, below the title", () => {
    const a = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
    }).anchors(card);
    expect(a.map((x) => x.portId)).toEqual(["p1", "p2", "p3"]);
    expect(a[0]?.position).toEqual({ x: -50, y: -40 + 30 + 10 });
    expect(a[2]?.position).toEqual({ x: -50, y: -40 + 30 + 30 });
    expect(a[1]?.position).toEqual({ x: 50, y: -40 + 30 + 10 });
    expect(a[0]?.normal).toEqual({ x: -1, y: 0 });
    expect(a[0]?.orientation).toBe(180);
    expect(a[1]?.normal).toEqual({ x: 1, y: 0 });
    expect(a[1]?.orientation).toBe(0);
  });

  it("vertical layout alternates the ports between the top and the bottom", () => {
    const a = createCardGeometry({ layout: "vertical" }).anchors(card);
    expect(a[0]?.position.x).toBeCloseTo(-50 + 100 / 3, 9);
    expect(a[0]?.position.y).toBe(-40);
    expect(a[0]?.normal).toEqual({ x: 0, y: -1 });
    expect(a[1]?.position).toEqual({ x: 0, y: 40 });
    expect(a[1]?.normal).toEqual({ x: 0, y: 1 });
  });

  it("rows sit at a fixed distance from the top, clamped to the bottom edge when the body is short", () => {
    const g = createCardGeometry({ titleHeight: 30, rowPitch: 20, rowTop: 10 });
    const sized = (height: number): NodeView => ({
      ...card,
      node: mkNode("n1", { size: { width: 100, height } }),
    });
    // Tall enough for both left rows (title + 2 rows = 70): rows keep their offsets.
    const tall = g.anchors(sized(120)).map((x) => x.position.y + 60);
    expect([tall[0], tall[2]]).toEqual([40, 60]);
    // Shorter than the rows: the second left port stacks on the bottom corner.
    const short = g.anchors(sized(50));
    expect(short[0]?.position).toEqual({ x: -50, y: -25 + 30 + 10 });
    expect(short[2]?.position).toEqual({ x: -50, y: 25 });
  });

  it("rows never extend below the body", () => {
    const small: NodeView = {
      ...card,
      node: mkNode("n1", { size: { width: 100, height: 40 } }),
    };
    const a = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
    }).anchors(small);
    for (const x of a) expect(x.position.y).toBeLessThanOrEqual(20);
  });
});

describe("the card places a port at its own placement", () => {
  it("Pin at a point of the card: placement x 1, y 0.5, orientation 0 is the middle of the right edge, wires leaving right", () => {
    const view: NodeView = {
      node: mkNode("n1", { size: { width: 100, height: 80 } }),
      ports: [
        mkPort("p1", "n1"),
        mkPort("pin", "n1", {
          placement: { x: 1, y: 0.5, orientation: 0 },
        }),
        mkPort("p2", "n1"),
      ],
    };
    const a = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
    }).anchors(view);
    expect(a.map((x) => x.portId)).toEqual(["p1", "pin", "p2"]);
    expect(a[1]?.position).toEqual({ x: 50, y: 0 });
    expect(a[1]?.normal).toEqual({ x: 1, y: 0 });
    expect(a[1]?.orientation).toBe(0);
    // The ports without a placement alternate among themselves: p1 left, p2 right.
    expect(a[0]?.position).toEqual({ x: -50, y: -40 + 30 + 10 });
    expect(a[2]?.position).toEqual({ x: 50, y: -40 + 30 + 10 });
  });

  it("a placement counts the title bar: y 0 is the top of the card", () => {
    const view: NodeView = {
      node: mkNode("n1", { size: { width: 100, height: 80 } }),
      ports: [mkPort("top", "n1", { placement: { x: 0.5, y: 0 } })],
    };
    const a = createCardGeometry().anchors(view);
    expect(a[0]?.position).toEqual({ x: 0, y: -40 });
    expect(a[0]?.orientation).toBe(270);
  });
});

/** A card of the given height whose ports carry the given signatures, in order. */
function signed(signatures: readonly (string | undefined)[], height = 200) {
  const ports = signatures.map((signature, i) =>
    mkPort(`p${i}`, "n1", signature === undefined ? {} : { signature }),
  );
  return {
    node: mkNode("n1", { size: { width: 100, height } }),
    ports,
  } satisfies NodeView;
}

const inLeft: CardSideOf = (p) => (p.signature === "in" ? "left" : "right");

describe("the app's rule for the side of a port on a card", () => {
  const top = -100;
  const row = (i: number) => top + 30 + 20 * (i + 0.5);

  it("Sides chosen from signatures: two in ports go left and the other right, in model order", () => {
    const g = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
      sideOf: inLeft,
    });
    const a = g.anchors(signed(["in", "out", "in"]));
    expect(a.map((x) => x.position)).toEqual([
      { x: -50, y: row(0) },
      { x: 50, y: row(0) },
      { x: -50, y: row(1) },
    ]);
    expect(a.map((x) => x.orientation)).toEqual([180, 0, 180]);
  });

  it("Different sides on one card: in ports spread along the top, the others along the right", () => {
    const g = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
      sideOf: (p) => (p.signature === "in" ? "top" : "right"),
    });
    const a = g.anchors(signed(["in", "out", "in", "out"]));
    expect(a[0]?.position.x).toBeCloseTo(-50 + 100 / 3, 9);
    expect(a[2]?.position.x).toBeCloseTo(-50 + 200 / 3, 9);
    expect([a[0]?.position.y, a[2]?.position.y]).toEqual([top, top]);
    expect(a[0]?.orientation).toBe(270);
    expect(a[1]?.position).toEqual({ x: 50, y: row(0) });
    expect(a[3]?.position).toEqual({ x: 50, y: row(1) });
    expect(a[3]?.orientation).toBe(0);
  });

  it("Ports the rule leaves out: A and B left, C left out, D right puts C on the left below A and B", () => {
    const sides = ["left", "left", undefined, "right"] as const;
    const g = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
      sideOf: (_p, index) => sides[index],
    });
    const a = g.anchors(signed(["a", "b", "c", "d"]));
    expect(a.map((x) => x.position)).toEqual([
      { x: -50, y: row(0) },
      { x: -50, y: row(1) },
      { x: -50, y: row(2) },
      { x: 50, y: row(0) },
    ]);
  });

  it("the ports left out alternate among themselves, starting with the first side", () => {
    const g = createCardGeometry({
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
      sideOf: (p) => (p.signature === "top" ? "top" : undefined),
    });
    const a = g.anchors(signed(["top", "x", "y", "z"]));
    expect(a[0]?.position.y).toBe(top);
    expect(a[1]?.position).toEqual({ x: -50, y: row(0) });
    expect(a[2]?.position).toEqual({ x: 50, y: row(0) });
    expect(a[3]?.position).toEqual({ x: -50, y: row(1) });
  });

  it("A placement of its own wins: a port the rule sends left is drawn at its own placement", () => {
    const g = createCardGeometry({ sideOf: () => "left" });
    const view: NodeView = {
      node: mkNode("n1", { size: { width: 100, height: 80 } }),
      ports: [
        mkPort("p1", "n1", { placement: { x: 1, y: 1, orientation: 90 } }),
      ],
    };
    const a = g.anchors(view);
    expect(a[0]?.position).toEqual({ x: 50, y: 40 });
    expect(a[0]?.orientation).toBe(90);
  });

  it("Stretching keeps spacing: a taller card leaves the distance between its left ports unchanged", () => {
    const g = createCardGeometry({ sideOf: inLeft });
    const gap = (height: number) => {
      const a = g.anchors(signed(["in", "in", "out"], height));
      return (a[1]?.position.y ?? 0) - (a[0]?.position.y ?? 0);
    };
    expect(gap(120)).toBe(24);
    expect(gap(400)).toBe(24);
  });

  it("a vertical card with a rule keeps left and right rows below the title bar", () => {
    const g = createCardGeometry({
      layout: "vertical",
      titleHeight: 30,
      rowPitch: 20,
      rowTop: 10,
      sideOf: (p) => (p.signature === "in" ? "left" : undefined),
    });
    const a = g.anchors(signed(["in", "x", "y"]));
    expect(a[0]?.position).toEqual({ x: -50, y: row(0) });
    expect(a[1]?.position).toEqual({ x: 0, y: top });
    expect(a[2]?.position).toEqual({ x: 0, y: 100 });
  });
});

describe("painted vs hit bounds", () => {
  it("painted vs hit bounds: the label margin enlarges painted bounds only", () => {
    const g = createCardGeometry({ labelMargin: 12 });
    const hit = shapeBounds(g.hitShape(card));
    const painted = g.paintedBounds(card);
    expect(hit).toEqual(g.bodyBounds(card));
    expect(painted).toEqual({ x: -62, y: -52, w: 124, h: 104 });
    expect(rectContainsRect(painted, hit)).toBe(true);
    expect(painted.w).toBeGreaterThan(hit.w);
  });
});

describe("the default card rows are padded evenly", () => {
  it("the first row's centre is 18 below the 28-unit title bar, and rows are 24 apart", () => {
    const a = createCardGeometry().anchors({
      node: mkNode("n1", { size: { width: 100, height: 120 } }),
      ports: [mkPort("p1", "n1"), mkPort("p2", "n1"), mkPort("p3", "n1")],
    });
    expect(a[0]?.position.y).toBe(-60 + 28 + 18);
    expect(a[2]?.position.y).toBe(-60 + 28 + 18 + 24);
  });
});
