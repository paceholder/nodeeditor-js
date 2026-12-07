import { describe, expect, it } from "vitest";
import type { PathGeometry } from "../../../core/index.js";
import { grabZoneAt } from "./grab-zone.js";

const grabEndAt = (path: PathGeometry, t: number, zoom: number) =>
  grabZoneAt(path, t, zoom)?.end;

const line = (length: number): PathGeometry => ({
  kind: "line",
  p0: { x: 0, y: 0 },
  p1: { x: length, y: 0 },
});

describe("the grab zone of a connection", () => {
  it("is the quarter of the length next to each end", () => {
    const path = line(400);
    expect(grabEndAt(path, 0.1, 1)).toBe("from");
    expect(grabEndAt(path, 0.25, 1)).toBe("from");
    expect(grabEndAt(path, 0.3, 1)).toBeUndefined();
    expect(grabEndAt(path, 0.7, 1)).toBeUndefined();
    expect(grabEndAt(path, 0.75, 1)).toBe("to");
    expect(grabEndAt(path, 0.9, 1)).toBe("to");
  });

  it("says where it stops, the same wherever in it the point is", () => {
    const path = line(400);
    for (const t of [0.02, 0.1, 0.24]) {
      expect(grabZoneAt(path, t, 1)?.until).toBeCloseTo(0.25);
    }
    expect(grabZoneAt(path, 0.9, 1)?.until).toBeCloseTo(0.75);
    // Zones longer than half the wire stop at the middle.
    expect(grabZoneAt(line(40), 0.2, 1)?.until).toBeCloseTo(0.5);
  });

  it("is never shorter than 24 CSS pixels, whatever the zoom", () => {
    // 60 units: a quarter is 15, so the 24 px minimum decides.
    expect(grabEndAt(line(60), 0.38, 1)).toBe("from");
    expect(grabEndAt(line(60), 0.45, 1)).toBeUndefined();
    // At zoom 2 the minimum is 12 units, under the quarter.
    expect(grabEndAt(line(60), 0.38, 2)).toBeUndefined();
  });

  it("covers a very short wire completely, the exact middle taking the to end", () => {
    expect(grabEndAt(line(40), 0.4, 1)).toBe("from");
    expect(grabEndAt(line(40), 0.5, 1)).toBe("to");
  });

  it("is measured along the path, not in a straight line", () => {
    // A U shape: 100 right, 200 down, 100 left; its ends are only 200 apart.
    const path: PathGeometry = {
      kind: "polyline",
      p0: { x: 0, y: 0 },
      via: [
        { x: 100, y: 0 },
        { x: 100, y: 200 },
      ],
      p1: { x: 0, y: 200 },
    };
    expect(grabEndAt(path, 0.2, 1)).toBe("from");
    expect(grabEndAt(path, 0.5, 1)).toBeUndefined();
    expect(grabEndAt(path, 0.8, 1)).toBe("to");
  });
});
