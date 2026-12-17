import { describe, expect, it } from "vitest";
import {
  DEFAULT_TOOL_OPTIONS,
  resolveToolOptions,
} from "../tools/thresholds.js";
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
    expect(activeGridStep({ snapMode: "off", gridStep: 20 })).toBe(undefined);
  });

  it("the default mode is grid, so an app that sets only a grid step still snaps", () => {
    expect(DEFAULT_TOOL_OPTIONS.snapMode).toBe("grid");
    expect(activeGridStep(resolveToolOptions({ gridStep: 10 }))).toBe(10);
    expect(activeGridStep(resolveToolOptions())).toBe(undefined);
  });

  it("the alignment mode never gives a grid step, whatever the step set", () => {
    expect(activeGridStep({ snapMode: "alignment", gridStep: 20 })).toBe(
      undefined,
    );
  });

  it("port snapping is off by default and works with any mode", () => {
    expect(DEFAULT_TOOL_OPTIONS.portSnapping).toBe(false);
    for (const snapMode of ["off", "grid", "alignment"] as const) {
      expect(
        resolveToolOptions({ snapMode, portSnapping: {} }).portSnapping,
      ).toEqual({
        radiusPx: 12,
        directions: ["opposite", "perpendicular"],
      });
    }
  });

  it("a partial port snapping object keeps the other defaults, and the reach defaults to one", () => {
    expect(
      resolveToolOptions({ portSnapping: { radiusPx: 20 } }).portSnapping,
    ).toEqual({
      radiusPx: 20,
      directions: ["opposite", "perpendicular"],
    });
    expect(resolveToolOptions().alignmentReach).toBe(1);
  });

  it("a patch with the off mode turns snapping off and keeps the grid step", () => {
    const options = resolveToolOptions({ gridStep: 10, snapMode: "off" });
    expect(options.gridStep).toBe(10);
    expect(activeGridStep(options)).toBe(undefined);
  });
});
