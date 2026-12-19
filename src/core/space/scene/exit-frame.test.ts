import { describe, expect, it } from "vitest";
import { groupId } from "../../base/ids/ids.js";
import { rect } from "../geometry/spaces.js";
import { exitFrame } from "./exit-frame.js";

const frame = rect<"world">(-16, -16, 72, 52);
const g = groupId("g");
const h = groupId("h");
const frameOf = (id: typeof g) => (id === g ? frame : undefined);

describe("a wire that leaves a group stays out of its frame: the frame an end leaves", () => {
  it("is the end's group frame when the other end is in no group or in another group", () => {
    expect(exitFrame(g, undefined, frameOf)).toBe(frame);
    expect(exitFrame(g, h, frameOf)).toBe(frame);
  });

  it("is none when both ends are in one group, the end is in no group, or the frame is unknown", () => {
    expect(exitFrame(g, g, frameOf)).toBeUndefined();
    expect(exitFrame(undefined, g, frameOf)).toBeUndefined();
    expect(exitFrame(h, undefined, frameOf)).toBeUndefined();
  });
});
