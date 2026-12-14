import { describe, expect, it } from "vitest";
import { nodeId } from "../../base/ids/ids.js";
import { extractFragment } from "../fragment/extract.js";
import {
  backendSnapshot,
  boxRegistry,
  fakeCreator,
  seededModel,
} from "./test-kit.js";

/** Nodes A and B of a backend-owned document whose backend names new nodes, creation off. */
function closed() {
  const creator = fakeCreator();
  const { model } = seededModel({
    registry: boxRegistry(),
    nodeCreation: "delegated",
    onDelegate: creator.onDelegate,
    capabilityDefaults: { create: false },
  });
  return { model, creator };
}

describe("refusing creation for the whole model in a backend-owned document", () => {
  it("a delegated paste is refused before the backend is asked and shows nothing", () => {
    const { model, creator } = closed();
    const fragment = extractFragment(model.reader, { nodes: [nodeId("A")] });
    if (!fragment.ok) throw new Error("extract failed");
    const result = model.execute({
      kind: "paste",
      fragment: fragment.value.fragment,
      placement: { kind: "offset", by: { x: 0, y: 100 } },
    });
    expect(result.status === "rejected" && result.rejection.code).toBe(
      "not-creatable",
    );
    expect(creator.intents).toEqual([]);
    expect(model.placeholders()).toEqual([]);
  });

  it("a synced graph can still add nodes", () => {
    const { model } = closed();
    const pushed = model.syncGraph(
      backendSnapshot((s) =>
        s.nodes.push({
          id: "N1",
          type: "box",
          position: { x: 300, y: 50 },
          size: { width: 40, height: 20 },
          ports: [],
          payload: null,
        }),
      ),
    );
    expect(pushed.status).toBe("applied");
    expect(model.reader.getNode(nodeId("N1"))).toBeDefined();
  });
});
