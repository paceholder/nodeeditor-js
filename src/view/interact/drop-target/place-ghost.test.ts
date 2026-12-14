import { describe, expect, it } from "vitest";
import { placeGhost } from "./place-ghost.js";

const at = (x: number, y: number) => ({ x, y }) as never;

describe("where a dropped item lands", () => {
  it("without a grid the item is centred on the pointer", () => {
    const p = placeGhost(at(103, 58), { width: 60, height: 40 }, undefined);
    expect(p.topLeft).toEqual({ x: 73, y: 38 });
    expect(p.centre).toEqual({ x: 103, y: 58 });
  });

  it("with a grid the top-left corner snaps and the centre follows from it", () => {
    const p = placeGhost(at(130, 80), { width: 60, height: 40 }, 20);
    expect(p.topLeft).toEqual({ x: 100, y: 60 });
    expect(p.centre).toEqual({ x: 130, y: 80 });
    const q = placeGhost(at(133, 91), { width: 60, height: 40 }, 20);
    expect(q.topLeft).toEqual({ x: 100, y: 80 });
    expect(q.centre).toEqual({ x: 130, y: 100 });
  });

  it("a grid step that is zero, negative or not a number snaps nothing", () => {
    for (const step of [0, -5, Number.NaN]) {
      expect(
        placeGhost(at(103, 58), { width: 60, height: 40 }, step).topLeft,
      ).toEqual({ x: 73, y: 38 });
    }
  });
});
