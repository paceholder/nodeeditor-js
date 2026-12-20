/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { type GroupId, nodeId } from "../../../core/index.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selConn,
  selNode,
} from "../../browser-support.js";
import { clipboardModel } from "../../interact/clipboard/clipboard-fixtures.js";
import { mouse } from "../../interact/input/input-test-support.js";
import { mountView } from "../../mount-view.js";
import { createCardPainter } from "../presets/card-painter.js";
import { createImageSymbolPainter } from "../presets/image-symbol-painter.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME } from "../theme/tokens.js";
import { OVERVIEW_ICON_FILL_ALPHA } from "./overview-painter.js";

const cleanup = cleanupScope();

/** Largest per-channel difference between a pixel and a `#rrggbb` colour. */
function distance(
  pixel: readonly [number, number, number, number],
  color: string,
): number {
  const n = Number.parseInt(color.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return Math.max(...rgb.map((c, i) => Math.abs(c - (pixel[i] ?? 0))));
}

describe("overview level", () => {
  it("overview keeps what matters: selection and the error border drawn, port glyphs not, all visible entities counted", async () => {
    // 200 x 100 nodes; at zoom 0.1 each is 20 x 10 CSS px. World origin at (300, 200).
    const big = { w: 200, h: 100 };
    const model = buildModel(
      [
        twoPortNode("sel", -1500, -1000, big),
        twoPortNode("err", 1500, -1000, big),
        twoPortNode("a", -1500, 1000, big),
        twoPortNode("b", 1500, 1000, big),
        twoPortNode("plain", 0, 0, big),
      ],
      [["csel", "a", "aR", "b", "bL"]],
    );
    const r = model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: nodeId("err"),
          fields: { status: { new: { level: "error" } } },
        },
      ],
    });
    expect(r.status).toBe("accepted");
    const view = mountView(makeHost(600, 400), {
      model,
      initialViewport: { zoom: 0.1, panX: 300, panY: 200 },
    });
    cleanup(() => view.dispose());
    view.selection.replace([selNode("sel"), selConn("csel")]);
    await frames();
    const scene = view.canvases.scene;

    // Selected node: its own right edge (x 150 + 10) is the selection colour.
    expect(
      distance(pixelAt(scene, 160, 100), DEFAULT_THEME.selectionColor),
    ).toBeLessThan(40);
    // Selected connection, halfway between a and b.
    // Lines keep half their width zoomed out, so they are thin and smoothed: near the colour.
    expect(
      distance(pixelAt(scene, 300, 300), DEFAULT_THEME.selectionColor),
    ).toBeLessThan(60);
    // Error border on the top edge of "err" (centre 450, 100; 20 x 10 CSS px).
    expect(
      distance(pixelAt(scene, 450, 95), DEFAULT_THEME.errorColor),
    ).toBeLessThan(120);
    // No port glyph on the right anchor of "plain" (310, 200): just outside the edge, where a
    // glyph would reach and the thin border does not, the transparent canvas shows.
    expect(pixelAt(scene, 311, 200)[3]).toBe(0);
    // An unselected node body still shows its fill.
    expect(distance(pixelAt(scene, 300, 200), DEFAULT_THEME.nodeFill)).toBe(0);

    const stats = view.renderStats();
    expect(stats.nodes).toEqual({ painted: 5, culled: 0 });
    expect(stats.paths).toEqual({ painted: 1, culled: 0 });
  });
});

describe("icon nodes at the overview level", () => {
  it("a node drawn as an icon keeps its icon colour at overview, outlined in it and lightly filled, and a card keeps the node colours", async () => {
    // 200 x 200 nodes, 20 CSS px at zoom 0.1; world origin at (100, 100).
    const big = { w: 200, h: 200 };
    const model = buildModel(
      [twoPortNode("icon", 0, 0, big), twoPortNode("tinted", 1000, 0, big)],
      [],
    );
    const painters = createPainterRegistries();
    const types = model.reader;
    const type = types.getNode(nodeId("icon"))?.type as string;
    painters.nodes.register(type, createImageSymbolPainter());
    const view = mountView(makeHost(600, 400), {
      model,
      painters,
      initialViewport: { zoom: 0.1, panX: 100, panY: 100 },
      theme: { nodeOverrides: { tinted: { iconTint: "#3cc4ff" } } },
    });
    cleanup(() => view.dispose());
    await frames();
    const scene = view.canvases.scene;
    // The scene canvas is transparent: the middle of a block is its colour at the light fill's
    // opacity, and its outline (the block's top edge at y = 90) is the full colour.
    const light = Math.round(OVERVIEW_ICON_FILL_ALPHA * 255);
    const middle = pixelAt(scene, 100, 100);
    expect(distance(middle, DEFAULT_THEME.textColor)).toBeLessThanOrEqual(2);
    expect(Math.abs((middle[3] ?? 0) - light)).toBeLessThanOrEqual(2);
    const tinted = pixelAt(scene, 200, 100);
    expect(distance(tinted, "#3cc4ff")).toBeLessThanOrEqual(2);
    expect(Math.abs((tinted[3] ?? 0) - light)).toBeLessThanOrEqual(2);
    // The outline is about one pixel wide here, so it is antialiased across two rows:
    // clearly more opaque than the fill, in the same colour.
    const edge = [89, 90, 91].map((y) => pixelAt(scene, 100, y));
    expect(
      edge.some(
        (p) =>
          (p[3] ?? 0) >= light + 60 &&
          distance(p, DEFAULT_THEME.textColor) <= 3,
      ),
    ).toBe(true);

    painters.nodes.replace(type, createCardPainter());
    await frames();
    expect(distance(pixelAt(scene, 100, 100), DEFAULT_THEME.nodeFill)).toBe(0);
  });
});

describe("dragging at the overview level", () => {
  /**
   * 200 x 100 nodes a and b centred at (0, 0) and (400, 0), shown at zoom 0.1 with the
   * world origin at (100, 200): each is 20 x 10 CSS px. A drag of a by (0, 600) world units
   * moves the drawn nodes 60 px down.
   */
  async function dragAt(prepare: "locked group" | "selection") {
    const big = { w: 200, h: 100 };
    const model = clipboardModel(
      [twoPortNode("a", 0, 0, big), twoPortNode("b", 400, 0, big)],
      [],
    );
    const view = mountView(makeHost(600, 400), {
      model,
      initialViewport: { zoom: 0.1, panX: 100, panY: 200 },
    });
    cleanup(() => view.dispose());
    if (prepare === "locked group") {
      const made = model.groupNodes([nodeId("a"), nodeId("b")]);
      if (made.status !== "accepted") throw new Error("group failed");
      model.setGroupLocked(made.changed.groups[0] as GroupId, true);
    } else view.selection.replace([selNode("a"), selNode("b")]);
    await frames();
    const m = mouse(view);
    m.down(0, 0);
    m.move(0, 300);
    m.move(0, 600);
    await frames();
    const at = (x: number, y: number) => [
      pixelAt(view.canvases.scene, x, y)[3],
      pixelAt(view.canvases.interaction, x, y)[3],
    ];
    const during = { old: [at(100, 200), at(140, 200)], moved: at(140, 260) };
    m.up(0, 600);
    await frames();
    const after = { old: [at(100, 200), at(140, 200)], moved: at(140, 260) };
    return { during, after, b: model.reader.getNode(nodeId("b"))?.position };
  }

  for (const prepare of ["locked group", "selection"] as const) {
    it(`dragging a member of a ${prepare} draws every moved node only where the drag puts it, on no layer at its old place, during the drag and after the drop`, async () => {
      const { during, after, b } = await dragAt(prepare);
      expect(b).toEqual({ x: 400, y: 600 });
      // Old places are empty on the scene and interaction layers alike.
      expect(during.old).toEqual([
        [0, 0],
        [0, 0],
      ]);
      expect(after.old).toEqual([
        [0, 0],
        [0, 0],
      ]);
      // The ghost is on the interaction layer during the drag, the node on the scene after.
      expect(during.moved[1]).toBeGreaterThan(0);
      expect(after.moved[0]).toBe(255);
    });
  }
});
