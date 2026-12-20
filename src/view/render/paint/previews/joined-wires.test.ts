import { describe, expect, it } from "vitest";
import { connectionId, nodeId, portId } from "../../../../core/index.js";
import type { DecorationCache } from "../../decorations/decoration-cache.js";
import { joinedWires, withProposals } from "./joined-wires.js";
import type { JoinedPair } from "./preview-types.js";

const pair = (target: string, connectionKind?: string): JoinedPair => ({
  moving: { node: nodeId("a"), port: portId("aR") },
  target: { node: nodeId(target), port: portId(`${target}L`) },
  position: { x: 0, y: 0 },
  touching: false,
  evaluation: {
    state: "compatible",
    occupiedMark: false,
    reason: undefined,
    code: undefined,
    ...(connectionKind === undefined ? {} : { connectionKind }),
  },
});

describe("wires of joined pairs in the move preview", () => {
  it("take the kind the policy planned, the default one otherwise, and differ in their IDs", () => {
    const wires = joinedWires([pair("b", "pipe"), pair("c")]);
    expect(wires.map((w) => w.record.kind)).toEqual(["pipe", "default"]);
    expect(new Set(wires.map((w) => w.id)).size).toBe(2);
  });

  it("are decorated as proposals, and stored connections as before", () => {
    const asked: string[] = [];
    const decorations: DecorationCache = {
      node: () => [],
      connection: (c) => {
        asked.push(`stored ${c.id}`);
        return [];
      },
      proposed: (c) => {
        asked.push(`proposed ${c.ends[1].port}`);
        return [];
      },
      invalidate: () => {},
    };
    const wires = joinedWires([pair("b")]);
    const { decorations: used } = withProposals({ decorations }, wires);
    const record = wires[0]?.record;
    if (!record) throw new Error("a wire expected");
    used.connection(record);
    used.connection({ ...record, id: connectionId("w") });
    expect(asked).toEqual(["proposed bL", "stored w"]);
  });
});
