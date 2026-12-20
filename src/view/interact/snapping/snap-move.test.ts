import { describe, expect, it } from "vitest";
import { nodeId, type Point } from "../../../core/index.js";
import {
  cornerNode,
  createToolHarness,
} from "../../test-support/tool-harness.js";
import { DEFAULT_PORT_SNAPPING } from "./snap-mode.js";
import {
  type PortSnapContext,
  type SnapMoveInput,
  snapMove,
} from "./snap-move.js";

const world = (x: number, y: number): Point<"world"> =>
  ({ x, y }) as Point<"world">;

/** A 60 by 40 node whose displayed top-left is (3, 7), centred at (33, 27). */
const anchor = { position: { x: 33, y: 27 }, corner: { x: -30, y: -20 } };
const grid20 = { snapMode: "grid", gridStep: 20 } as const;

function offsetOf(
  to: Point<"world">,
  over: Partial<Parameters<typeof snapMove>[0]> = {},
) {
  return snapMove({
    start: world(33, 27),
    current: to,
    anchor,
    options: grid20,
    suppress: false,
    ...over,
  }).offset;
}

describe("snapping the node's corner", () => {
  it("puts the displayed top-left of the anchor on the grid", () => {
    // Raw offset (100, 51) puts the corner at (103, 58): it lands on (100, 60).
    expect(offsetOf(world(133, 78))).toEqual({ x: 97, y: 53 });
  });

  it("returns the raw drag offset when the suppression modifier is held", () => {
    expect(offsetOf(world(133, 78), { suppress: true })).toEqual({
      x: 100,
      y: 51,
    });
  });

  it("returns the raw drag offset when no grid step is set", () => {
    expect(
      offsetOf(world(133, 78), {
        options: { snapMode: "grid", gridStep: undefined },
      }),
    ).toEqual({ x: 100, y: 51 });
  });

  it("returns the raw drag offset in off mode even with a grid step", () => {
    expect(
      offsetOf(world(133, 78), {
        options: { snapMode: "free", gridStep: 20 },
      }),
    ).toEqual({ x: 100, y: 51 });
  });

  it("returns the raw drag offset when there is no anchor node", () => {
    expect(offsetOf(world(133, 78), { anchor: undefined })).toEqual({
      x: 100,
      y: 51,
    });
  });
});

describe("snapping priority", () => {
  const h = createToolHarness({
    nodes: [cornerNode("m", 0, 0), cornerNode("t", 200, 100)],
  });
  // "m" has its right port at (40, 10) and "t" its left port at (200, 110).
  const mAnchor = { position: { x: 20, y: 10 }, corner: { x: -20, y: -10 } };
  const ports = (over: Partial<PortSnapContext> = {}): PortSnapContext => ({
    scene: h.scene,
    moved: [nodeId("m")],
    zoom: 1,
    portsVisible: true,
    portRadiusPx: 4,
    memory: {},
    ...over,
  });
  const run = (
    dx: number,
    dy: number,
    options: SnapMoveInput["options"],
    over: Partial<SnapMoveInput> = {},
  ) =>
    snapMove({
      start: world(20, 10),
      current: world(20 + dx, 10 + dy),
      anchor: mAnchor,
      options,
      suppress: false,
      ports: ports(),
      ...over,
    });
  const magnet = {
    snapMode: "free",
    gridStep: 20,
    portSnapping: DEFAULT_PORT_SNAPPING,
  } as const;
  const align = {
    snapMode: "alignment",
    gridStep: 20,
    portSnapping: false,
    alignmentReach: 2,
  } as const;

  it("port snapping wins over alignment and the grid and moves both axes", () => {
    const r = run(155, 95, { ...magnet, snapMode: "alignment" });
    expect(r.offset).toEqual({ x: 160, y: 100 });
    expect(r.snaps.map((p) => [p.moving, p.target])).toEqual([["mR", "tL"]]);
    expect(r.guides).toEqual([]);
  });

  it("port snapping works with the mode off", () => {
    expect(run(155, 95, magnet).offset).toEqual({ x: 160, y: 100 });
  });

  it("alignment alone levels y and leaves x free", () => {
    const r = run(100, 95, align);
    expect(r.offset).toEqual({ x: 100, y: 100 });
    expect(r.guides).toHaveLength(1);
    expect(r.guides[0]?.axis).toBe("y");
    expect(r.snaps).toEqual([]);
  });

  it("outside the port zone the mode applies again", () => {
    // Raw offset (100, 95): the right port is 100 units from the target, y is 5 off.
    expect(
      run(100, 95, { ...magnet, snapMode: "alignment", alignmentReach: 2 })
        .offset,
    ).toEqual({
      x: 100,
      y: 100,
    });
    expect(run(100, 95, { ...magnet, snapMode: "grid" }).offset).toEqual({
      x: 100,
      y: 100,
    });
    expect(run(103, 93, magnet).offset).toEqual({ x: 103, y: 93 });
  });

  it("alignment works with port snapping off and gives no grid snap", () => {
    expect(run(103, 93, align).offset).toEqual({ x: 103, y: 100 });
  });

  it("suppression gives the raw offset whatever is on", () => {
    const r = run(
      155,
      95,
      { ...magnet, snapMode: "alignment" },
      { suppress: true },
    );
    expect(r.offset).toEqual({ x: 155, y: 95 });
    expect(r.guides).toEqual([]);
    expect(r.snaps).toEqual([]);
  });

  it("below the zoom where ports are hidden nothing aligns or snaps", () => {
    const r = run(
      155,
      95,
      { ...magnet, snapMode: "alignment" },
      {
        ports: ports({ portsVisible: false }),
      },
    );
    expect(r.offset).toEqual({ x: 155, y: 95 });
  });

  it("the grid result is unchanged when port snapping does not capture", () => {
    expect(
      run(133, 78, { ...grid20, portSnapping: DEFAULT_PORT_SNAPPING }).offset,
    ).toEqual(run(133, 78, grid20, { ports: undefined }).offset);
  });

  it("the previous choice is kept as memory and a moved port leaves the zone with hysteresis", () => {
    const first = run(155, 95, magnet);
    // 14 units away is outside the radius of 12 but inside radius plus a third.
    const kept = run(160, 95 - 9, magnet, {
      ports: ports({ memory: first.memory }),
    });
    expect(kept.snaps).toHaveLength(1);
    const dropped = run(160, 95 - 9, magnet);
    expect(dropped.snaps).toHaveLength(0);
  });

  it("the radius is in screen pixels: zoomed in, the world distance shrinks", () => {
    // At zoom 4 a radius of 12 px is 3 world units; the pair is 7 away.
    expect(run(155, 95, magnet, { ports: ports({ zoom: 4 }) }).snaps).toEqual(
      [],
    );
  });
});
