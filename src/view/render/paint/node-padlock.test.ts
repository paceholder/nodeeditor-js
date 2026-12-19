import { describe, expect, it, vi } from "vitest";
import {
  createGeometryScene,
  nodeId,
  type Viewport,
} from "../../../core/index.js";
import { DEFAULT_GROUP_FRAME_METRICS } from "../../../core/space/geometry/group-frame.js";
import { buildModel } from "../../../core/space/scene/scene-fixtures.js";
import { createAssetService } from "../assets/asset-service.js";
import { createPaintFrame } from "../primitives/frame.js";
import { drawPadlock } from "../primitives/icons.js";
import type { NodePaintInput } from "../registries/painter-types.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { PADLOCK_LINE_PX } from "./node-padlock.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_VIEW_STATE,
  paintScene,
} from "./scene-layer.js";

vi.mock("../primitives/icons.js", async (original) => {
  const real = await original<typeof import("../primitives/icons.js")>();
  return { ...real, drawPadlock: vi.fn(real.drawPadlock) };
});

/** A context that ignores every call and property. */
function silentContext(): CanvasRenderingContext2D {
  const props = {
    measureText: (text: string) => ({ width: text.length * 6 }),
  };
  return new Proxy(props, {
    get: (t, k) => (k in t ? t[k as never] : () => {}),
    set: () => true,
  }) as unknown as CanvasRenderingContext2D;
}

const LOCK_PX = DEFAULT_GROUP_FRAME_METRICS.lockSizePx;

function paint(viewport: Viewport, throwing = false) {
  const model = buildModel([{ id: "n", x: 0, y: 0, w: 120, h: 60, ports: [] }]);
  const scene = createGeometryScene(model);
  const painters = createPainterRegistries();
  const seen: NodePaintInput["state"][] = [];
  painters.nodes.replace("t", {
    paint(_ctx, input) {
      seen.push(input.state);
      if (throwing) throw new Error("painter failed");
    },
  });
  vi.mocked(drawPadlock).mockClear();
  paintScene(
    silentContext(),
    {
      reader: model.reader,
      scene,
      painters,
      zOrder: DEFAULT_Z_ORDER,
      state: { ...EMPTY_VIEW_STATE, isBlocked: (id) => id === "n" },
      assets: createAssetService(),
      fault: () => {},
    },
    createPaintFrame(
      { width: 800, height: 600, dpr: 1 },
      viewport,
      DEFAULT_THEME,
    ),
  );
  scene.dispose();
  return { seen, calls: vi.mocked(drawPadlock).mock.calls };
}

describe("Padlock inside the title area", () => {
  it("tells the painter the node is blocked and draws the padlock after it, even when it throws", () => {
    const { seen, calls } = paint({ zoom: 1, panX: 400, panY: 300 }, true);
    expect(seen[0]?.blocked).toBe(true);
    expect(calls.length).toBeGreaterThan(0);
  });

  it("draws it at the overview detail level too", () => {
    const zoom = DEFAULT_THEME.lodOverviewBelow / 2;
    const { seen, calls } = paint({ zoom, panX: 400, panY: 300 });
    expect(seen).toEqual([]);
    expect(calls.length).toBeGreaterThan(0);
  });

  it("puts the padlock inside the body's top-right corner", () => {
    const { calls } = paint({ zoom: 1, panX: 400, panY: 300 });
    const box = calls.at(-1)?.[1];
    if (!box) throw new Error("no padlock");
    expect(box.x + box.w).toBeLessThanOrEqual(60);
    expect(box.y).toBeGreaterThanOrEqual(-30);
  });
});

describe("Same padlock as a group", () => {
  it("the node's padlock and a locked group's padlock have the same box side and line width at any zoom", () => {
    for (const zoom of [0.5, 1, 2.5]) {
      const model = buildModel([
        { id: "n", x: 0, y: 0, w: 120, h: 60, ports: [] },
        { id: "m", x: 0, y: 200, w: 120, h: 60, ports: [] },
      ]);
      const made = model.groupNodes([nodeId("m")]);
      if (made.status !== "accepted") throw new Error("group failed");
      const group = made.changed.groups[0];
      if (!group) throw new Error("no group");
      model.setGroupLocked(group, true);
      const scene = createGeometryScene(model);
      vi.mocked(drawPadlock).mockClear();
      paintScene(
        silentContext(),
        {
          reader: model.reader,
          scene,
          painters: createPainterRegistries(),
          zOrder: DEFAULT_Z_ORDER,
          state: { ...EMPTY_VIEW_STATE, isBlocked: (id) => id === "n" },
          assets: createAssetService(),
          fault: () => {},
        },
        createPaintFrame(
          { width: 2000, height: 2000, dpr: 1 },
          { zoom, panX: 1000, panY: 600 },
          DEFAULT_THEME,
        ),
      );
      scene.dispose();
      const calls = vi.mocked(drawPadlock).mock.calls;
      // The group's halo and its padlock, then the node's halo and its padlock.
      const groupCall = calls[1];
      const nodeCall = calls.at(-1);
      expect((groupCall?.[1].w ?? 0) * zoom).toBeCloseTo(LOCK_PX);
      expect((nodeCall?.[1].w ?? 0) * zoom).toBeCloseTo(LOCK_PX);
      expect(nodeCall?.[1].h).toBeCloseTo(groupCall?.[1].h ?? 0);
      expect(nodeCall?.[3]).toBeCloseTo(groupCall?.[3] ?? 0);
      expect((nodeCall?.[3] ?? 0) * zoom).toBeCloseTo(PADLOCK_LINE_PX);
      expect(nodeCall?.[2]).toBe(true);
    }
  });
});
