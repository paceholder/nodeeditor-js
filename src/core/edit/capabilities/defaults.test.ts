import { describe, expect, it } from "vitest";
import { copyCapabilities } from "../../data/model/capability-overrides.js";
import { createGraphModel } from "../../graph-model.js";
import { copyCapabilityDefaults } from "./defaults.js";
import type { CapabilityDefaults } from "./types.js";

describe("model-wide capability defaults: the option is checked", () => {
  it("copies node actions and create", () => {
    const value = { move: false, resize: true, create: false };
    const copy = copyCapabilityDefaults(value);
    expect(copy).toEqual(value);
    expect(copy).not.toBe(value);
    expect(copyCapabilityDefaults(undefined)).toBeUndefined();
  });

  it("refuses an unknown key or a value that is not a boolean, naming the option", () => {
    for (const bad of [
      { fly: true },
      { move: "no" },
      { create: 0 },
      [],
      null,
    ] as unknown as CapabilityDefaults[]) {
      expect(() => copyCapabilityDefaults(bad)).toThrow(/capabilityDefaults/);
    }
    expect(() =>
      createGraphModel({
        capabilityDefaults: { fly: true } as unknown as CapabilityDefaults,
      }),
    ).toThrow(/capabilityDefaults/);
  });

  it("create stays a model option: a node record cannot carry it", () => {
    expect(copyCapabilities({ create: false })).toBeUndefined();
  });
});
