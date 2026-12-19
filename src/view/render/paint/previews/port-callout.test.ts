import { describe, expect, it } from "vitest";
import { placeCallout } from "./port-callout.js";

const v = (x: number, y: number) => ({ x, y }) as never;

describe("The callout at a port opens away from the wire and stays inside the view", () => {
  it("a wire from above opens the callout below the port, starting just left of it", () => {
    const box = placeCallout(v(200, 100), v(100, 40), 180, 600, 400);
    expect(box.below).toBe(true);
    expect(box.y).toBeGreaterThan(100);
    expect(box.x).toBe(188);
  });

  it("a wire from below opens it above", () => {
    const box = placeCallout(v(200, 100), v(100, 160), 180, 600, 400);
    expect(box.below).toBe(false);
    expect(box.y + box.h).toBeLessThan(100);
  });

  it("near the bottom it flips above; near the right edge it moves left", () => {
    const low = placeCallout(v(200, 380), v(100, 300), 180, 600, 400);
    expect(low.below).toBe(false);
    const right = placeCallout(v(590, 100), v(100, 40), 180, 600, 400);
    expect(right.x + right.w).toBeLessThanOrEqual(596);
  });
});
