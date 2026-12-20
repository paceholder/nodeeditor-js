/**
 * Overview cost with decorations: nodes and connections are drawn in batches, and only the
 * few with a decoration shown get a transform of their own.
 */
import { describe, expect, it } from "vitest";
import { createGeometryScene, nodeId } from "../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import { fakeContext, testFrame } from "../../test-support.js";
import { createAssetService } from "../assets/asset-service.js";
import { createDecorationCache } from "../decorations/decoration-cache.js";
import { defaultDecorations } from "../decorations/decoration-presets.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_ITEM_STATE,
  paintScene,
} from "./scene-layer.js";

function paintOverview(nodes: number, errorNodes: readonly string[]) {
  const model = buildModel(
    Array.from({ length: nodes }, (_, i) =>
      twoPortNode(`n${i}`, (i % 20) * 120, Math.floor(i / 20) * 80),
    ),
  );
  if (errorNodes.length > 0) {
    const r = model.submit({
      ops: errorNodes.map((id) => ({
        op: "update" as const,
        entity: "node" as const,
        id: nodeId(id),
        fields: { status: { new: { level: "error" as const } } },
      })),
    });
    expect(r.status).toBe("accepted");
  }
  const scene = createGeometryScene(model);
  const { ctx, calls } = fakeContext();
  paintScene(
    ctx,
    {
      reader: model.reader,
      scene,
      painters: createPainterRegistries(),
      zOrder: DEFAULT_Z_ORDER,
      state: EMPTY_ITEM_STATE,
      assets: createAssetService(),
      decorations: createDecorationCache({
        reader: model.reader,
        policy: defaultDecorations,
      }),
    },
    testFrame({
      zoom: DEFAULT_THEME.lodOverviewBelow / 4,
      panX: 400,
      panY: 300,
    }),
  );
  scene.dispose();
  return calls.filter((c) => c === "setTransform").length;
}

describe("overview painting with decorations", () => {
  it("a node without a shown decoration costs no transform of its own, however many there are", () => {
    expect(paintOverview(400, [])).toBe(paintOverview(40, []));
  });

  it("a node with a shown decoration still gets its own transform", () => {
    const plain = paintOverview(400, []);
    expect(paintOverview(400, ["n3", "n7"])).toBe(plain + 2);
  });
});
