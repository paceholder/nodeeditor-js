import { describe, expect, it } from "vitest";
import {
  DEFAULT_INTERACTION_OPTIONS,
  resolveInteractionOptions,
} from "../tools/interaction-options.js";
import { activeGridStep } from "./snap-mode.js";

describe("snapping mode", () => {
  it("grid mode with a positive step snaps to that step", () => {
    expect(activeGridStep({ snapMode: "grid", gridStep: 20 })).toBe(20);
  });

  it("grid mode with no step or a non-positive step snaps to nothing", () => {
    expect(activeGridStep({ snapMode: "grid", gridStep: undefined })).toBe(
      undefined,
    );
    expect(activeGridStep({ snapMode: "grid", gridStep: 0 })).toBe(undefined);
    expect(activeGridStep({ snapMode: "grid", gridStep: -5 })).toBe(undefined);
  });

  it("off mode snaps to nothing whatever the grid step", () => {
    expect(activeGridStep({ snapMode: "free", gridStep: 20 })).toBe(undefined);
  });

  it("the default mode is grid, so an app that sets only a grid step still snaps", () => {
    expect(DEFAULT_INTERACTION_OPTIONS.snapMode).toBe("grid");
    expect(activeGridStep(resolveInteractionOptions({ gridStep: 10 }))).toBe(
      10,
    );
    expect(activeGridStep(resolveInteractionOptions())).toBe(undefined);
  });

  it("the alignment mode never gives a grid step, whatever the step set", () => {
    expect(activeGridStep({ snapMode: "alignment", gridStep: 20 })).toBe(
      undefined,
    );
  });

  it("port snapping is off by default and works with any mode", () => {
    expect(DEFAULT_INTERACTION_OPTIONS.portSnapping).toBe(false);
    for (const snapMode of ["free", "grid", "alignment"] as const) {
      expect(
        resolveInteractionOptions({ snapMode, portSnapping: {} }).portSnapping,
      ).toEqual({
        radiusPx: 12,
        minAngle: 45,
      });
    }
  });

  it("a partial port snapping object keeps the other defaults, and the reach defaults to one", () => {
    expect(
      resolveInteractionOptions({ portSnapping: { radiusPx: 20 } })
        .portSnapping,
    ).toEqual({
      radiusPx: 20,
      minAngle: 45,
    });
    expect(resolveInteractionOptions().alignmentReach).toBe(1);
  });

  it("a patch with the off mode turns snapping off and keeps the grid step", () => {
    const options = resolveInteractionOptions({
      gridStep: 10,
      snapMode: "free",
    });
    expect(options.gridStep).toBe(10);
    expect(activeGridStep(options)).toBe(undefined);
  });
});
