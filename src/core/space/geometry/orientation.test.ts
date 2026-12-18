import { describe, expect, it } from "vitest";
import type { QuarterTurns } from "../../data/model/values.js";
import { applyVector } from "./affine.js";
import { nodeTransform } from "./node-transform.js";
import {
  normalizeDegrees,
  orientationVector,
  vectorOrientation,
  worldOrientation,
} from "./orientation.js";

const TURNS: readonly QuarterTurns[] = [0, 1, 2, 3];

describe("the angle rule: degrees clockwise as seen on screen, 0 right and 90 down", () => {
  it("0 points right, 90 down, 180 left and 270 up, exactly", () => {
    expect(orientationVector(0)).toEqual({ x: 1, y: 0 });
    expect(orientationVector(90)).toEqual({ x: 0, y: 1 });
    expect(orientationVector(180)).toEqual({ x: -1, y: 0 });
    expect(orientationVector(270)).toEqual({ x: 0, y: -1 });
    expect(orientationVector(-90)).toEqual({ x: 0, y: -1 });
  });

  it("orientations are normalized between 0 and 360: -45 reads as 315 and 720 as 0", () => {
    expect(normalizeDegrees(-45)).toBe(315);
    expect(normalizeDegrees(720)).toBe(0);
    expect(Object.is(normalizeDegrees(-360), 0)).toBe(true);
    expect(normalizeDegrees(359.5)).toBe(359.5);
  });

  it("a node rotated one quarter turn clockwise turns a port oriented 0 to 90", () => {
    expect(worldOrientation(0, 1, false)).toBe(90);
    expect(worldOrientation(0, 2, false)).toBe(180);
    expect(worldOrientation(270, 1, false)).toBe(0);
  });

  it("a mirrored node flips the orientation as the transform flips x", () => {
    expect(worldOrientation(0, 0, true)).toBe(180);
    expect(worldOrientation(90, 0, true)).toBe(90);
    expect(worldOrientation(45, 0, true)).toBe(135);
    for (const rotation of TURNS) {
      for (const mirrored of [false, true]) {
        const t = nodeTransform({
          position: { x: 0, y: 0 },
          rotation,
          mirrored,
        });
        for (const local of [0, 30, 45, 90, 135, 200, 270, 315]) {
          const moved = applyVector(t, orientationVector(local));
          expect(worldOrientation(local, rotation, mirrored)).toBe(
            vectorOrientation(moved),
          );
        }
      }
    }
  });

  it("an orientation read from a vector is exact for the axes and the diagonals", () => {
    expect(vectorOrientation({ x: 1, y: 1 })).toBe(45);
    expect(vectorOrientation({ x: -1, y: 1 })).toBe(135);
    expect(vectorOrientation({ x: -1, y: -1 })).toBe(225);
    expect(vectorOrientation({ x: 0.5, y: -0.5 })).toBe(315);
    expect(vectorOrientation({ x: 0, y: -3 })).toBe(270);
    expect(vectorOrientation({ x: -2, y: 0 })).toBe(180);
  });

  it("a zero or non-finite vector has no orientation", () => {
    expect(vectorOrientation({ x: 0, y: 0 })).toBeUndefined();
    expect(vectorOrientation({ x: Number.NaN, y: 1 })).toBeUndefined();
  });
});
