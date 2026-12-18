import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_OPTIONS, resolveToolOptions } from "./thresholds.js";

describe("reconnect option", () => {
  it("is off unless the app sets an object (reconnect release and cancellation)", () => {
    expect(DEFAULT_TOOL_OPTIONS.reconnect).toBe(false);
    expect(resolveToolOptions().reconnect).toBe(false);
    expect(resolveToolOptions({ reconnect: false }).reconnect).toBe(false);
  });

  it("an empty object turns it on with the defaults", () => {
    expect(resolveToolOptions({ reconnect: {} }).reconnect).toEqual({
      onEmptyDrop: "cancel",
    });
  });

  it("a partial object keeps the defaults of the fields it omits", () => {
    expect(
      resolveToolOptions({ reconnect: { onEmptyDrop: "delete" } }).reconnect,
    ).toEqual({ onEmptyDrop: "delete" });
    expect(resolveToolOptions({ reconnect: {} }).reconnect).toEqual({
      onEmptyDrop: "cancel",
    });
  });

  it("leaves the other options at their defaults", () => {
    expect(resolveToolOptions({ reconnect: {} }).dragThresholdPx).toEqual(
      DEFAULT_TOOL_OPTIONS.dragThresholdPx,
    );
  });
});

describe("the smallest snapping angle is a number from 0 to 180", () => {
  it("accepts 0, 180 and the values between", () => {
    for (const minAngle of [0, 45, 90, 180]) {
      const { portSnapping } = resolveToolOptions({
        portSnapping: { minAngle },
      });
      expect(portSnapping).toMatchObject({ minAngle });
    }
  });

  it("throws for a negative, too large, non-finite or non-number angle (programmer misuse)", () => {
    for (const minAngle of [-1, 181, Number.NaN, Infinity, "45"]) {
      expect(() =>
        resolveToolOptions({
          portSnapping: { minAngle: minAngle as number },
        }),
      ).toThrow(RangeError);
    }
  });
});
