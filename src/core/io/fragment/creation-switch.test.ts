import { describe, expect, it } from "vitest";
import type { Rejection } from "../../base/result.js";
import { delegatingModel } from "../../edit/commands/test-kit.js";
import type { GraphModel } from "../../graph-model.js";
import { fragmentOf, make, makeModel } from "./test-kit.js";

const placement = { kind: "offset", by: { x: 20, y: 20 } } as const;

/** A model with creation off, holding the document of a seed with two pipes. */
function closedModel() {
  const seed = makeModel();
  const a = make(seed, "pipe", 0, 0);
  const b = make(seed, "pipe", 100, 0);
  const model = makeModel({
    registry: seed.registry,
    capabilityDefaults: { create: false },
  });
  model.replaceDocument({
    nodes: seed.reader.nodes(),
    ports: seed.reader.ports(),
    connections: seed.reader.connections(),
    groups: seed.reader.groups(),
    idCounters: seed.idCounters(),
  });
  return {
    model,
    nodes: [a.node, b.node],
    fragment: fragmentOf(seed, [a.node]),
  };
}

function refusal(model: GraphModel, command: Parameters<GraphModel["can"]>[0]) {
  const can = model.can(command);
  const result = model.execute(command);
  return {
    available: can.available,
    code: !can.available ? can.rejection.code : undefined,
    status: result.status,
    rejection:
      result.status === "rejected"
        ? (result.rejection as Rejection)
        : undefined,
  };
}

describe("refusing creation for the whole model", () => {
  it("create, paste and duplicate are refused with not-creatable and reported unavailable", () => {
    const { model, nodes, fragment } = closedModel();
    const before = model.reader.revision();
    for (const command of [
      { kind: "createNode", type: "pipe", position: { x: 0, y: 0 } },
      { kind: "paste", fragment, placement },
      { kind: "duplicate", nodes, placement },
    ] as const) {
      const r = refusal(model, command);
      expect(r).toMatchObject({
        available: false,
        code: "not-creatable",
        status: "rejected",
      });
      expect(r.rejection?.message).toMatch(/capabilityDefaults\.create/);
    }
    expect(model.reader.revision()).toBe(before);
    // Other edits are unaffected.
    expect(model.can({ kind: "deleteEntities", nodes }).available).toBe(true);
  });

  it("a type that declares creatable: true is exempt", () => {
    const { model } = closedModel();
    model.registry.register({
      type: "palette",
      label: "Palette",
      creatable: true,
      defaultSize: { width: 10, height: 10 },
    });
    const r = model.createNode("palette", { x: 0, y: 0 });
    expect(r.status).toBe("accepted");
    expect(model.createNode("pipe", { x: 0, y: 0 }).status).toBe("rejected");
  });

  it("delegated creation is refused before the backend is asked", () => {
    const { model, intents, pair } = delegatingModel({ noCreation: true });
    for (const command of [
      { kind: "createNode", type: "pipe", position: { x: 0, y: 0 } },
      { kind: "duplicate", nodes: [pair.a.node], placement },
    ] as const) {
      const r = refusal(model, command);
      expect(r).toMatchObject({ available: false, code: "not-creatable" });
    }
    expect(intents).toEqual([]);
  });
});
