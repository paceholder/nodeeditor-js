import { describe, expect, it } from "vitest";
import type { PortRecord } from "../../data/model/records.js";
import { kindFromSharedType } from "./kind-from-shared-type.js";

const port = (typeKey: string) => ({ typeKey }) as PortRecord;

describe("kind from a shared port type", () => {
  it("is the port type when both ports have it", () => {
    expect(kindFromSharedType(port("signal"), port("signal"))).toBe("signal");
  });

  it("is default when the port types differ", () => {
    expect(kindFromSharedType(port("signal"), port("power"))).toBe("default");
  });
});
