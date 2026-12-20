import { describe, expect, it } from "vitest";
import {
  DEFAULT_INTERACTION_OPTIONS,
  resolveInteractionOptions,
} from "./interaction-options.js";

describe("reconnect option", () => {
  it("is off unless the app sets an object (reconnect release and cancellation)", () => {
    expect(DEFAULT_INTERACTION_OPTIONS.reconnect).toBe(false);
    expect(resolveInteractionOptions().reconnect).toBe(false);
    expect(resolveInteractionOptions({ reconnect: false }).reconnect).toBe(
      false,
    );
  });

  it("an empty object turns it on with the defaults", () => {
    expect(resolveInteractionOptions({ reconnect: {} }).reconnect).toEqual({
      onEmptyDrop: "cancel",
    });
  });

  it("a partial object keeps the defaults of the fields it omits", () => {
    expect(
      resolveInteractionOptions({ reconnect: { onEmptyDrop: "delete" } })
        .reconnect,
    ).toEqual({ onEmptyDrop: "delete" });
    expect(resolveInteractionOptions({ reconnect: {} }).reconnect).toEqual({
      onEmptyDrop: "cancel",
    });
  });

  it("leaves the other options at their defaults", () => {
    expect(
      resolveInteractionOptions({ reconnect: {} }).dragThresholdPx,
    ).toEqual(DEFAULT_INTERACTION_OPTIONS.dragThresholdPx);
  });
});

describe("the smallest snapping angle is a number from 0 to 180", () => {
  it("accepts 0, 180 and the values between", () => {
    for (const minAngle of [0, 45, 90, 180]) {
      const { portSnapping } = resolveInteractionOptions({
        portSnapping: { minAngle },
      });
      expect(portSnapping).toMatchObject({ minAngle });
    }
  });

  it("throws for a negative, too large, non-finite or non-number angle (programmer misuse)", () => {
    for (const minAngle of [-1, 181, Number.NaN, Infinity, "45"]) {
      expect(() =>
        resolveInteractionOptions({
          portSnapping: { minAngle: minAngle as number },
        }),
      ).toThrow(RangeError);
    }
  });
});

describe("hold to connect is opt-in", () => {
  it("is off unless the app sets an object", () => {
    expect(DEFAULT_INTERACTION_OPTIONS.holdToConnect).toBe(false);
    expect(resolveInteractionOptions().holdToConnect).toBe(false);
    expect(
      resolveInteractionOptions({ holdToConnect: false }).holdToConnect,
    ).toBe(false);
  });

  it("an empty object turns it on with 400 ms, and a set time replaces it", () => {
    expect(
      resolveInteractionOptions({ holdToConnect: {} }).holdToConnect,
    ).toEqual({
      holdMs: 400,
    });
    expect(
      resolveInteractionOptions({ holdToConnect: { holdMs: 0 } }).holdToConnect,
    ).toEqual({ holdMs: 0 });
  });

  it("does not turn port snapping on", () => {
    expect(resolveInteractionOptions({ holdToConnect: {} }).portSnapping).toBe(
      false,
    );
  });

  it("throws for a negative, non-finite or non-number time (programmer misuse)", () => {
    for (const holdMs of [-1, Number.NaN, Infinity, "500"]) {
      expect(() =>
        resolveInteractionOptions({
          holdToConnect: { holdMs: holdMs as number },
        }),
      ).toThrow(RangeError);
    }
  });
});
