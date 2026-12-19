import { describe, expect, it } from "vitest";
import {
  type NodeRecord,
  nodeId,
  type PortRecord,
  portId,
} from "../../../core/index.js";
import { arrowsAtHeads, defaultDecorations } from "./decoration-presets.js";
import type { ConnectionDecorationInput } from "./decoration-types.js";

const port = (id: string) => ({ id: portId(id) }) as PortRecord;
const input = (
  direction: ConnectionDecorationInput["direction"],
): ConnectionDecorationInput => ({
  connection: { kind: "default", ends: [] as never },
  ports: [port("a"), port("b")],
  nodes: [{} as NodeRecord, {} as NodeRecord],
  direction,
});

describe("Arrow at the head", () => {
  it("one arrow at the head of a one-way connection, one at each end of a two-way one, none without a direction", () => {
    expect(
      arrowsAtHeads(
        input({ way: "one", tail: portId("a"), head: portId("b") }),
      ),
    ).toEqual([{ key: "arrow", anchor: { end: portId("b") } }]);
    expect(arrowsAtHeads(input({ way: "both" }))).toEqual([
      { key: "arrow", anchor: { end: portId("a") } },
      { key: "arrow", anchor: { end: portId("b") } },
    ]);
    expect(arrowsAtHeads(input(undefined))).toEqual([]);
  });
});

describe("Node status border", () => {
  it("the default policy puts a status border on the outline of a node with a status, and nothing otherwise", () => {
    const node = (status?: NodeRecord["status"]) =>
      ({ id: nodeId("n"), ...(status ? { status } : {}) }) as NodeRecord;
    const of = (n: NodeRecord) =>
      defaultDecorations.node?.({ node: n, ports: [], connections: [] });
    expect(of(node({ level: "warning" }))).toEqual([
      { key: "status-border", anchor: "outline", data: "warning" },
    ]);
    expect(of(node())).toEqual([]);
  });
});
