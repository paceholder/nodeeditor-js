import { describe, expect, it } from "vitest";
import { DEFAULT_TOOL_OPTIONS, resolveToolOptions } from "./thresholds.js";

describe("reconnect option", () => {
  it("is off unless the host sets an object (reconnect release and cancellation)", () => {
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
