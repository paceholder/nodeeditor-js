import { describe, expect, it } from "vitest";
import { nodeId, portId } from "../../base/ids/ids.js";
import { mkNode, mkPort } from "../../data/model/test-helpers.js";
import { createGeometryRegistry } from "../geometry/geometry-registry.js";
import type { NodeGeometry, NodeView } from "../geometry/node-geometry.js";
import { createCardGeometry } from "../geometry/presets/card-geometry.js";
import { point, rect } from "../geometry/spaces.js";
import { createGeometryScene } from "./geometry-scene.js";
import { buildModel } from "./scene-fixtures.js";

/** An app geometry that sizes the node from its title: 10 units per character. */
function titled(dependsOn?: NodeGeometry["dependsOn"]): NodeGeometry {
  const box = (view: NodeView) => {
    const w = 10 * (view.node.title ?? "").length;
    return rect<"local">(-w / 2, -5, w, 10);
  };
  return {
    bodyBounds: box,
    hitShape: (view) => ({ kind: "rect", bounds: box(view) }),
    paintedBounds: box,
    anchors: () => [],
    ...(dependsOn ? { dependsOn } : {}),
  };
}

const retitle = (model: ReturnType<typeof buildModel>, title: string) =>
  model.submit({
    ops: [
      {
        op: "update",
        entity: "node",
        id: nodeId("a"),
        fields: { title: { old: "ab", new: title } },
      },
    ],
  });

function setup(geometry: NodeGeometry) {
  const model = buildModel([]);
  model.submit({
    ops: [
      {
        op: "add",
        entity: "node",
        record: {
          id: nodeId("a"),
          type: "label",
          position: { x: 0, y: 0 },
          size: { width: 0, height: 0 },
          rotation: 0,
          mirrored: false,
          z: 0,
          ports: [],
          title: "ab",
          payload: null,
        },
      },
    ],
  });
  const registry = createGeometryRegistry();
  registry.register("label", geometry);
  return { model, scene: createGeometryScene(model, { registry }) };
}

describe("geometry may declare content dependencies", () => {
  it("a geometry that declares title follows a title change", () => {
    const { model, scene } = setup(titled(["title"]));
    expect(scene.node(nodeId("a"))?.bodyBounds.w).toBe(20);
    retitle(model, "abcdef");
    expect(scene.node(nodeId("a"))?.bodyBounds.w).toBe(60);
  });

  it("an undeclared content change does not rebuild the geometry", () => {
    const { model, scene } = setup(titled());
    const before = scene.stats().nodeRebuilds;
    retitle(model, "abcdef");
    expect(scene.stats().nodeRebuilds).toBe(before);
    expect(scene.node(nodeId("a"))?.record.title).toBe("abcdef");
  });
});

/** An app geometry that puts a port on the left when its signature is `in`. */
const bySignature: NodeGeometry = {
  bodyBounds: () => rect<"local">(-20, -10, 40, 20),
  hitShape: () => ({ kind: "rect", bounds: rect<"local">(-20, -10, 40, 20) }),
  paintedBounds: () => rect<"local">(-20, -10, 40, 20),
  anchors: (view) =>
    view.ports.map((p) => {
      const left = p.signature === "in";
      return {
        portId: p.id,
        position: point<"local">(left ? -20 : 20, 0),
        normal: point<"local">(left ? -1 : 1, 0),
        captureRadiusPx: 6,
      };
    }),
};

function withPort(geometry: NodeGeometry) {
  const model = buildModel([]);
  model.submit({
    ops: [
      {
        op: "add",
        entity: "node",
        record: mkNode("a", { type: "pin", ports: [portId("p")] }),
      },
      {
        op: "add",
        entity: "port",
        record: mkPort("p", "a", { signature: "in" }),
      },
    ],
  });
  const registry = createGeometryRegistry();
  registry.register("pin", geometry);
  const scene = createGeometryScene(model, { registry });
  const resign = () =>
    model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: portId("p"),
          fields: { signature: { old: "in", new: "out" } },
        },
      ],
    });
  const anchorX = () => scene.node(nodeId("a"))?.anchors[0]?.position.x;
  return { model, scene, resign, anchorX };
}

describe("a signature change rebuilds the node's geometry", () => {
  it("a signature change re-places the port when the app's rule reads it", () => {
    const { resign, anchorX } = withPort(bySignature);
    expect(anchorX()).toBe(-20);
    resign();
    expect(anchorX()).toBe(20);
  });

  it("Signature change re-places the port: a card whose sideOf reads the signature moves it to the other side at once", () => {
    const card = createCardGeometry({
      sideOf: (p) => (p.signature === "in" ? "left" : "right"),
    });
    const { resign, anchorX } = withPort(card);
    const before = anchorX() ?? 0;
    expect(before).toBeLessThan(0);
    resign();
    expect(anchorX()).toBe(-before);
  });

  it("a signature change does not move an anchor when no rule reads it", () => {
    const fixed: NodeGeometry = {
      ...bySignature,
      anchors: (view) =>
        view.ports.map((p) => ({
          portId: p.id,
          position: point<"local">(-20, 0),
          normal: point<"local">(-1, 0),
          captureRadiusPx: 6,
        })),
    };
    const { resign, anchorX } = withPort(fixed);
    const before = anchorX();
    resign();
    expect(anchorX()).toBe(before);
  });
});

describe("a change of any port field a placement rule reads rebuilds the node's geometry", () => {
  const ruleReading = (
    read: (p: { type: string; name?: string; label?: string }) => boolean,
  ) => createCardGeometry({ sideOf: (p) => (read(p) ? "left" : "right") });

  for (const [field, rule, edit] of [
    ["type", ruleReading((p) => p.type === "a"), { type: "b" }],
    ["name", ruleReading((p) => p.name === undefined), { name: "x" }],
    ["label", ruleReading((p) => p.label === undefined), { label: "X" }],
  ] as const) {
    it(`a sideOf that reads the ${field} re-places the port after setPorts changes it`, () => {
      const { model, anchorX } = withPort(rule);
      expect(
        model.setPorts(
          nodeId("a"),
          [{ id: portId("p"), type: "a", signature: "in" }],
          "reject",
        ).status,
      ).toBe("accepted");
      const before = anchorX() ?? 0;
      expect(before).toBeLessThan(0);
      expect(
        model.setPorts(
          nodeId("a"),
          [{ id: portId("p"), type: "a", signature: "in", ...edit }],
          "reject",
        ).status,
      ).toBe("accepted");
      expect(anchorX()).toBe(-before);
    });
  }

  it("a limit change does not rebuild the geometry", () => {
    const { model, scene } = withPort(ruleReading(() => true));
    const before = scene.stats().nodeRebuilds;
    model.submit({
      ops: [
        {
          op: "update",
          entity: "port",
          id: portId("p"),
          fields: { limit: { new: 2 } },
        },
      ],
    });
    expect(scene.stats().nodeRebuilds).toBe(before);
  });
});
