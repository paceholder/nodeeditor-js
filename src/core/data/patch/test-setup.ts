/** Shared fixture for patch tests: a structure seeded with two connected nodes. */
import { portId } from "../../base/ids/ids.js";
import { createGraphStructure } from "../model/graph-structure.js";
import { createGraphReader } from "../model/reader.js";
import { mkConn, mkNode, mkPort } from "../model/test-helpers.js";
import { applyPatch } from "./apply.js";
import type { Patch } from "./types.js";
import type { PatchValidator } from "./validator.js";

export function seeded() {
  const structure = createGraphStructure();
  structure.batch((tx) => {
    tx.putNode(mkNode("n1", { ports: [portId("p1")] }));
    tx.putNode(mkNode("n2", { ports: [portId("p2"), portId("p3")] }));
    tx.putPort(mkPort("p1", "n1"));
    tx.putPort(mkPort("p2", "n2"));
    tx.putPort(mkPort("p3", "n2"));
    tx.putConnection(mkConn("c1", "n1", "p1", "n2", "p2"));
    tx.putConnection(mkConn("c2", "n1", "p1", "n2", "p3"));
  });
  const reader = createGraphReader(structure);
  const apply = (patch: Patch, validators: readonly PatchValidator[] = []) =>
    applyPatch(structure, reader, patch, validators, {
      origin: "local",
      operationId: "op1",
    });
  return { structure, reader, apply };
}
