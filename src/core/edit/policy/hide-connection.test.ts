import { describe, expect, it } from "vitest";
import { connectionId, portId } from "../../base/ids/ids.js";
import { createGraphStructure } from "../../data/model/graph-structure.js";
import { createGraphReader } from "../../data/model/reader.js";
import { mkConn, mkNode, mkPort } from "../../data/model/test-helpers.js";
import { hideConnection } from "./hide-connection.js";

describe("a reader that hides one connection", () => {
  it("counts a port as connected only by the connections it still shows", () => {
    const structure = createGraphStructure();
    structure.batch((tx) => {
      for (const n of ["1", "2", "3"]) {
        tx.putNode(mkNode(`n${n}`, { ports: [portId(`p${n}`)] }));
        tx.putPort(mkPort(`p${n}`, `n${n}`));
      }
      tx.putConnection(mkConn("c1", "n1", "p1", "n2", "p2"));
      tx.putConnection(mkConn("c2", "n3", "p3", "n2", "p2"));
    });
    const reader = hideConnection(
      createGraphReader(structure),
      connectionId("c1"),
    );
    expect(reader.isPortConnected(portId("p1"))).toBe(false);
    expect(reader.isPortConnected(portId("p2"))).toBe(true);
  });
});
