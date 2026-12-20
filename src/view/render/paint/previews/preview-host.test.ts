import { describe, expect, it } from "vitest";
import {
  connectionId,
  createGeometryScene,
  createRouterRegistry,
  nodeId,
  portId,
} from "../../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../../core/space/scene/scene-fixtures.js";
import { createAssetService } from "../../assets/asset-service.js";
import { createPainterRegistries } from "../../registries/painters.js";
import { DEFAULT_Z_ORDER, EMPTY_ITEM_STATE } from "../scene-layer.js";
import { createIdSet, createPreviewHost } from "./preview-host.js";
import type { ToolPreview } from "./preview-types.js";

function setup(reducedMotion = false) {
  const model = buildModel(
    [twoPortNode("a", 0, 0), twoPortNode("b", 200, 0)],
    [["c1", "a", "aR", "b", "bL"]],
  );
  const scene = createGeometryScene(model);
  const hidden = createIdSet();
  const blocked = createIdSet();
  const counts = { scene: 0, interaction: 0 };
  const host = createPreviewHost({
    interactionPainters: {
      add: () => () => {},
      invalidate: () => void counts.interaction++,
    },
    hidden,
    blocked,
    reducedMotion: () => reducedMotion,
    invalidateScene: () => void counts.scene++,
    bound: () => ({
      reader: model.reader,
      scene,
      routers: createRouterRegistry(),
      painters: createPainterRegistries(),
      zOrder: DEFAULT_Z_ORDER,
      state: EMPTY_ITEM_STATE,
      assets: createAssetService(),
    }),
  });
  return { host, hidden, blocked, counts };
}

const resize = (width: number): ToolPreview => ({
  kind: "resize",
  node: nodeId("a"),
  size: { width, height: 20 },
  position: { x: width / 2 - 20, y: 0 },
  fixed: { x: -1, y: -1 },
});

describe("a hold under reduced motion", () => {
  it("keeps the held pairs and drops their progress, so the outline is whole and still", () => {
    const move: ToolPreview = {
      kind: "move",
      offset: { x: 0, y: 0 },
      moving: [nodeId("a")],
      locked: [],
      held: [],
      heldProgress: 0.5,
    };
    for (const reduced of [false, true]) {
      const { host } = setup(reduced);
      host.set(move);
      const { heldProgress: _, ...still } = move;
      expect(host.current()).toEqual(reduced ? still : move);
    }
  });
});

describe("resize preview hides the node from the scene layer", () => {
  it("changes the hidden set only at resize start and end, not per pointer move", () => {
    const { host, hidden, counts } = setup();
    host.set(resize(41));
    expect(counts.scene).toBe(1);
    expect(hidden.has("a")).toBe(true);
    expect(hidden.has("c1")).toBe(true);
    expect(hidden.has("b")).toBe(false);
    for (let w = 42; w < 142; w++) host.set(resize(w));
    expect(counts.scene).toBe(1);
    expect(counts.interaction).toBe(101);
    host.set(null);
    expect(counts.scene).toBe(2);
    expect(hidden.has("a")).toBe(false);
    expect(hidden.has("c1")).toBe(false);
  });
});

describe("reconnect preview replaces the stored connection", () => {
  it("hides only the moved connection from the scene layer until the gesture ends", () => {
    const { host, hidden, counts } = setup();
    host.set({
      kind: "reconnect",
      connection: connectionId("c1"),
      end: "second",
      source: { node: nodeId("a"), port: portId("aR") },
      pointer: { x: 100, y: 50 },
      target: undefined,
      candidates: [],
    });
    expect(hidden.has("c1")).toBe(true);
    expect(hidden.has("a")).toBe(false);
    expect(hidden.has("b")).toBe(false);
    expect(counts.scene).toBe(1);
    host.set(null);
    expect(hidden.has("c1")).toBe(false);
    expect(counts.scene).toBe(2);
  });
});

const move = (dx: number, locked: readonly string[]): ToolPreview => ({
  kind: "move",
  offset: { x: dx, y: 0 },
  moving: [nodeId("a")],
  locked: locked.map(nodeId),
});

describe("a node a drag cannot move is blocked for the duration of the gesture", () => {
  it("marks the nodes the move leaves in place, changing the set only at gesture start and end", () => {
    const { host, blocked, counts } = setup();
    host.set(move(1, ["b"]));
    expect(counts.scene).toBe(1);
    expect(blocked.has("b")).toBe(true);
    expect(blocked.has("a")).toBe(false);
    for (let dx = 2; dx < 50; dx++) host.set(move(dx, ["b"]));
    // Pointer moves repaint the interaction layer only.
    expect(counts.scene).toBe(1);
    expect(counts.interaction).toBe(49);
    host.set(null);
    expect(counts.scene).toBe(2);
    expect(blocked.has("b")).toBe(false);
  });

  it("blocks nothing for a drag that moves every selected node, or for another gesture", () => {
    const { host, blocked } = setup();
    host.set(move(5, []));
    expect(blocked.has("a")).toBe(false);
    expect(blocked.has("b")).toBe(false);
    host.set(resize(50));
    expect(blocked.has("a")).toBe(false);
  });
});
