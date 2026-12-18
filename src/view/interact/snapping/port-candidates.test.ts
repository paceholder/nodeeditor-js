import { describe, expect, it } from "vitest";
import type { PortId } from "../../../core/index.js";
import {
  angleBetween,
  axesOf,
  canCoincide,
  coincidingPairs,
  findCoincide,
  findLevels,
  type SnapPort,
} from "./port-candidates.js";

const pid = (s: string) => s as PortId;
const port = (
  id: string,
  x: number,
  y: number,
  nx: number,
  ny: number,
): SnapPort => ({
  port: pid(id),
  position: { x, y },
  normal: { x: nx, y: ny },
  orientation:
    Number.isFinite(nx) && Number.isFinite(ny) && (nx !== 0 || ny !== 0)
      ? (Math.round((Math.atan2(ny, nx) * 180) / Math.PI) + 360) % 360
      : undefined,
});
/** A port oriented at `degrees`, clockwise from the right. */
const facing = (id: string, x: number, y: number, degrees: number) => ({
  ...port(
    id,
    x,
    y,
    Math.cos((degrees * Math.PI) / 180),
    Math.sin((degrees * Math.PI) / 180),
  ),
  orientation: degrees,
});
const right = (id: string, x: number, y: number) => port(id, x, y, 1, 0);
const left = (id: string, x: number, y: number) => port(id, x, y, -1, 0);
const bottom = (id: string, x: number, y: number) => port(id, x, y, 0, 1);
const top = (id: string, x: number, y: number) => port(id, x, y, 0, -1);

const base = { tolerance: 8, hysteresis: 4 };

describe("port levelling: which axis a port levels", () => {
  it("a horizontal normal levels y, a vertical one levels x", () => {
    expect(axesOf({ x: 1, y: 0 })).toEqual(["y"]);
    expect(axesOf({ x: -1, y: 0.2 })).toEqual(["y"]);
    expect(axesOf({ x: 0, y: 1 })).toEqual(["x"]);
  });

  it("a zero, non-finite or exactly diagonal normal levels both axes", () => {
    expect(axesOf({ x: 0, y: 0 })).toEqual(["x", "y"]);
    expect(axesOf({ x: Number.NaN, y: 1 })).toEqual(["x", "y"]);
    expect(axesOf({ x: 1, y: 1 })).toEqual(["x", "y"]);
  });
});

describe("port levelling: the choice of a level", () => {
  it("a right-hand port levels y with a left-hand port within the tolerance and leaves x", () => {
    const r = findLevels({
      ...base,
      moved: [right("m", 100, 53)],
      targets: [left("t", 300, 50)],
    });
    expect(r.y?.delta).toBe(-3);
    expect(r.x).toBeUndefined();
  });

  it("a bottom port levels x with a top port and leaves y", () => {
    const r = findLevels({
      ...base,
      moved: [bottom("m", 104, 80)],
      targets: [top("t", 100, 300)],
    });
    expect(r.x?.delta).toBe(-4);
    expect(r.y).toBeUndefined();
  });

  it("a port with no direction levels both axes at once", () => {
    const r = findLevels({
      ...base,
      moved: [port("m", 10, 10, 0, 0)],
      targets: [port("t", 14, 6, 0, 0)],
    });
    expect(r.x?.delta).toBe(4);
    expect(r.y?.delta).toBe(-4);
  });

  it("outside the tolerance nothing levels", () => {
    const r = findLevels({
      ...base,
      moved: [right("m", 100, 60)],
      targets: [left("t", 300, 50)],
    });
    expect(r).toEqual({});
  });

  it("never reads the connection policy: ports of any kind level", () => {
    const r = findLevels({
      ...base,
      moved: [right("m", 0, 0)],
      targets: [right("t", 50, 2)],
    });
    expect(r.y?.delta).toBe(2);
  });
});

describe("port levelling: both ports level on the axis", () => {
  it("a horizontal port does not level with a vertical one, nor a vertical with a horizontal", () => {
    const levels = (moved: SnapPort, target: SnapPort) =>
      findLevels({ ...base, moved: [moved], targets: [target] });
    expect(levels(right("m", 0, 0), top("t", 100, 3))).toEqual({});
    expect(levels(right("m", 0, 0), bottom("t", 3, 100))).toEqual({});
    expect(levels(top("m", 0, 0), left("t", 3, 100))).toEqual({});
  });

  it("a port with no direction levels with either", () => {
    const free = port("t", 100, 3, 0, 0);
    const r = findLevels({
      ...base,
      moved: [right("m", 0, 0)],
      targets: [free],
    });
    expect(r.y?.target).toBe("t");
  });

  it("a previous choice is dropped when its target turns to the other axis", () => {
    const moved = [right("m", 0, 0)];
    const first = findLevels({ ...base, moved, targets: [left("t", 100, 3)] });
    const turned = findLevels({
      ...base,
      moved,
      targets: [top("t", 100, 3)],
      previous: first,
    });
    expect(turned).toEqual({});
  });
});

describe("port levelling: a level moves to a clearly nearer port", () => {
  const old = left("old", 0, 3);
  const next = left("next", 400, 3);
  const at = (x: number, previous?: ReturnType<typeof findLevels>) =>
    findLevels({
      ...base,
      moved: [right("m", x, 0)],
      targets: [old, next],
      previous,
    });

  it("dragging away from one port toward another on the same level moves to the other", () => {
    const first = at(20);
    expect(first.y?.target).toBe("old");
    expect(at(300, first).y?.target).toBe("next");
  });

  it("near the middle, where neither is clearly nearer, the previous port stays", () => {
    const first = at(20);
    expect(at(210, first).y?.target).toBe("old");
    const other = at(390);
    expect(at(190, other).y?.target).toBe("next");
  });

  it("a clearly nearer port on a slightly different level takes over", () => {
    const first = at(20);
    const r = findLevels({
      ...base,
      moved: [right("m", 300, 0)],
      targets: [old, left("low", 400, -5)],
      previous: first,
    });
    expect(r.y).toMatchObject({ target: "low", delta: -5 });
  });
});

describe("level candidate choice", () => {
  it("the nearer of two candidates wins", () => {
    const r = findLevels({
      ...base,
      moved: [right("m", 0, 0)],
      targets: [left("far", 500, 3), left("near", 100, 3)],
    });
    expect(r.y?.target).toBe("near");
  });

  it("equal distances go to the lower target port ID", () => {
    const r = findLevels({
      ...base,
      moved: [right("m", 0, 0)],
      targets: [left("b", 100, 2), left("a", -100, 2)],
    });
    expect(r.y?.target).toBe("a");
  });

  it("the result is the same for shuffled input", () => {
    const moved = [right("m1", 0, 0), right("m2", 0, 40), left("m3", 0, 80)];
    const targets = [
      left("t1", 200, 2),
      left("t2", 200, 41),
      right("t3", -200, 83),
      left("t4", 90, -3),
    ];
    const a = findLevels({ ...base, moved, targets });
    const b = findLevels({
      ...base,
      moved: [...moved].reverse(),
      targets: [...targets].reverse(),
    });
    expect(b).toEqual(a);
  });

  it("jitter around the tolerance does not alternate between two candidates over 200 seeded frames", () => {
    let seed = 7;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    let previous: ReturnType<typeof findLevels> | undefined;
    const chosen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      // The moved port jitters 0..7 world units around y = 4, between two targets at 0 and 8.
      const y = 4 + (rnd() - 0.5) * 7;
      const r = findLevels({
        ...base,
        moved: [right("m", 0, y)],
        targets: [left("a", 200, 0), left("b", 200, 8)],
        previous,
      });
      previous = r;
      if (r.y) chosen.add(r.y.target);
    }
    expect(chosen.size).toBe(1);
  });

  it("a previous choice is kept up to the tolerance plus the hysteresis and then dropped", () => {
    const first = findLevels({
      ...base,
      moved: [right("m", 0, 6)],
      targets: [left("t", 100, 0)],
    });
    const kept = findLevels({
      ...base,
      moved: [right("m", 0, 11)],
      targets: [left("t", 100, 0)],
      previous: first,
    });
    expect(kept.y?.target).toBe("t");
    const dropped = findLevels({
      ...base,
      moved: [right("m", 0, 13)],
      targets: [left("t", 100, 0)],
      previous: first,
    });
    expect(dropped.y).toBeUndefined();
  });
});

describe("port snapping targets", () => {
  const radius = 12;

  it("the nearest port within the radius is chosen, whatever its kind", () => {
    const r = findCoincide({
      moved: [right("m", 0, 0)],
      targets: [top("near", 5, 0), left("far", 11, 0)],
      radius,
      hysteresis: 4,
    });
    expect(r?.target).toBe("near");
    expect(r?.shift).toEqual({ x: 5, y: 0 });
  });

  it("nothing is chosen outside the radius", () => {
    expect(
      findCoincide({
        moved: [right("m", 0, 0)],
        targets: [left("t", 13, 0)],
        radius,
        hysteresis: 4,
      }),
    ).toBeUndefined();
  });

  it("a tie goes to the lower target port ID, then the lower moving port ID", () => {
    const r = findCoincide({
      moved: [right("m2", 0, 0), right("m1", 0, 0)],
      targets: [left("b", 4, 0), left("a", -4, 0)],
      radius,
      hysteresis: 4,
    });
    expect(r?.target).toBe("a");
    expect(r?.moving).toBe("m1");
  });

  it("any port of the moved nodes can snap: the nearest pair over all moved ports wins", () => {
    const r = findCoincide({
      moved: [right("m1", 0, 0), left("m2", 0, 40)],
      targets: [top("t", 3, 38)],
      radius,
      hysteresis: 4,
    });
    expect(r?.moving).toBe("m2");
  });

  it("the result is the same for shuffled input", () => {
    const moved = [right("m1", 0, 0), left("m2", 0, 40)];
    const targets = [left("t1", 3, 38), left("t2", 6, 2), right("t3", -5, 5)];
    const a = findCoincide({ moved, targets, radius, hysteresis: 4 });
    const b = findCoincide({
      moved: [...moved].reverse(),
      targets: [...targets].reverse(),
      radius,
      hysteresis: 4,
    });
    expect(b).toEqual(a);
  });

  it("jitter at the boundary between two ports does not alternate over 200 seeded frames", () => {
    let seed = 11;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    let previous: ReturnType<typeof findCoincide>;
    const chosen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const x = 9 + (rnd() - 0.5) * 4;
      previous = findCoincide({
        moved: [right("m", x, 0)],
        targets: [left("a", 0, 0), left("b", 18, 0)],
        radius,
        hysteresis: 4,
        previous,
      });
      if (previous) chosen.add(previous.target);
    }
    expect(chosen.size).toBe(1);
  });

  it("a previous pair stays up to the radius plus the hysteresis and then drops", () => {
    const first = findCoincide({
      moved: [right("m", 10, 0)],
      targets: [left("t", 0, 0)],
      radius,
      hysteresis: 4,
    });
    const kept = findCoincide({
      moved: [right("m", 15, 0)],
      targets: [left("t", 0, 0)],
      radius,
      hysteresis: 4,
      previous: first,
    });
    expect(kept?.target).toBe("t");
    expect(
      findCoincide({
        moved: [right("m", 17, 0)],
        targets: [left("t", 0, 0)],
        radius,
        hysteresis: 4,
        previous: first,
      }),
    ).toBeUndefined();
  });
});

describe("several coinciding pairs", () => {
  it("a second pair whose geometry matches coincides after the shift and is listed", () => {
    const moved = [right("m1", 0, 0), right("m2", 0, 20)];
    const targets = [left("t1", 5, 0), left("t2", 5, 20)];
    const choice = findCoincide({ moved, targets, radius: 12, hysteresis: 4 });
    const pairs = coincidingPairs(
      moved,
      targets,
      choice?.shift ?? { x: 0, y: 0 },
      0.5,
    );
    expect(pairs.map((p) => [p.moving, p.target])).toEqual([
      ["m1", "t1"],
      ["m2", "t2"],
    ]);
  });

  it("only the chosen pair is listed when the geometry does not match", () => {
    const moved = [right("m1", 0, 0), right("m2", 0, 20)];
    const targets = [left("t1", 5, 0), left("t2", 5, 30)];
    const choice = findCoincide({ moved, targets, radius: 12, hysteresis: 4 });
    const pairs = coincidingPairs(
      moved,
      targets,
      choice?.shift ?? { x: 0, y: 0 },
      0.5,
    );
    expect(pairs.map((p) => [p.moving, p.target])).toEqual([["m1", "t1"]]);
  });
});

describe("port snapping: ports facing the same way", () => {
  const snap = (moved: SnapPort, target: SnapPort) =>
    findCoincide({
      moved: [moved],
      targets: [target],
      radius: 12,
      hysteresis: 4,
    })?.target;

  it("two ports facing the same way never snap together", () => {
    expect(snap(right("m", 0, 0), right("t", 3, 3))).toBeUndefined();
    expect(snap(left("m", 0, 0), left("t", 3, 3))).toBeUndefined();
    expect(snap(top("m", 0, 0), top("t", 3, 3))).toBeUndefined();
    expect(snap(bottom("m", 0, 0), bottom("t", 3, 3))).toBeUndefined();
  });

  it("opposite and perpendicular ports, and a port facing no way, snap", () => {
    expect(snap(right("m", 0, 0), left("t", 3, 3))).toBe("t");
    expect(snap(bottom("m", 0, 0), top("t", 3, 3))).toBe("t");
    expect(snap(top("m", 0, 0), left("t", 3, 3))).toBe("t");
    expect(snap(right("m", 0, 0), top("t", 3, 3))).toBe("t");
    expect(snap(right("m", 0, 0), port("t", 3, 3, 0, 0))).toBe("t");
  });

  it("a nearer port facing the same way does not hide a farther one that fits", () => {
    const r = findCoincide({
      moved: [right("m", 0, 0)],
      targets: [right("near", 2, 0), left("far", 8, 0)],
      radius: 12,
      hysteresis: 4,
    });
    expect(r?.target).toBe("far");
  });

  it("ports facing the same way are not listed as a coinciding pair", () => {
    const pairs = coincidingPairs(
      [right("m1", 0, 0), right("m2", 0, 20)],
      [left("t1", 5, 0), right("t2", 5, 20)],
      { x: 5, y: 0 },
      0.5,
    );
    expect(pairs.map((p) => p.target)).toEqual(["t1"]);
  });

  it("alignment still levels ports facing the same way", () => {
    const levels = findLevels({
      ...base,
      moved: [top("m", 0, 0)],
      targets: [top("t", 3, 100)],
    });
    expect(levels.x?.target).toBe("t");
  });
});

describe("port snapping: the smallest angle between two ports that snap", () => {
  const snapAt = (moved: SnapPort, target: SnapPort, minAngle?: number) =>
    findCoincide({
      moved: [moved],
      targets: [target],
      radius: 12,
      hysteresis: 4,
      ...(minAngle === undefined ? {} : { minAngle }),
    })?.target;

  it("Same way by default: a right-hand port dragged onto another right-hand port does not snap", () => {
    expect(snapAt(right("m", 0, 0), right("t", 3, 3))).toBeUndefined();
  });

  it("The set is changed: with minAngle 0 a right-hand port snaps onto another right-hand port", () => {
    expect(snapAt(right("m", 0, 0), right("t", 3, 3), 0)).toBe("t");
    expect(
      coincidingPairs(
        [right("m", 0, 0)],
        [right("t", 3, 3)],
        { x: 3, y: 3 },
        0.5,
        0,
      ).length,
    ).toBe(1);
  });

  it("Perpendicular ports: a top port snaps to another node's left-hand port", () => {
    expect(snapAt(top("m", 0, 0), left("t", 3, 3))).toBe("t");
  });

  it("Diagonal ports: a port at 45 does not snap to one at 45 and snaps to ones at 90 and 225", () => {
    const m = facing("m", 0, 0, 45);
    expect(snapAt(m, facing("t", 3, 3, 45))).toBeUndefined();
    expect(snapAt(m, facing("t", 3, 3, 90))).toBe("t");
    expect(snapAt(m, facing("t", 3, 3, 225))).toBe("t");
  });

  it("Orientations are normalized: -45 and 135 are 180 degrees apart and may snap", () => {
    expect(angleBetween(-45, 135)).toBe(180);
    expect(angleBetween(350, 10)).toBe(20);
    expect(angleBetween(0, 720)).toBe(0);
    expect(snapAt(facing("m", 0, 0, -45), facing("t", 3, 3, 135))).toBe("t");
  });

  it("a pair exactly minAngle apart snaps and one a degree closer does not", () => {
    expect(canCoincide(0, 45)).toBe(true);
    expect(canCoincide(0, 44)).toBe(false);
    expect(canCoincide(10, 70, 60)).toBe(true);
    expect(canCoincide(10, 69, 60)).toBe(false);
  });

  it("a port without an orientation pairs with any, whatever minAngle is", () => {
    expect(snapAt(right("m", 0, 0), port("t", 3, 3, 0, 0), 180)).toBe("t");
    expect(canCoincide(undefined, 90, 180)).toBe(true);
  });
});
