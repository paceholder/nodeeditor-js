/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import { mkNode } from "../../../core/data/model/test-helpers.js";
import {
  createGeometryRegistry,
  createImageSymbolGeometry,
  type NodeRecord,
  nodeId,
} from "../../../core/index.js";
import {
  buildModel,
  type ConnSpec,
  type NodeSpec,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  selNode,
  solidSvg,
  until,
} from "../../browser-support.js";
import { mountView } from "../../mount-view.js";
import type { ViewOptions } from "../../view-types.js";
import type { AssetSource } from "../assets/asset-types.js";
import { createImageSymbolPainter } from "../presets/image-symbol-painter.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME } from "../theme/tokens.js";

const cleanup = cleanupScope();
const big = { w: 200, h: 100 };
const RED = "#ff0000";

interface Calls {
  nodes: { id: string; title: boolean; selected: boolean; hovered: boolean }[];
  connections: { id: string; selected: boolean }[];
  ports: number;
}

/** A view whose painters fill each node red (or its picture) and write down what they get. */
function setup(
  nodes: readonly NodeSpec[],
  conns: readonly ConnSpec[] = [],
  options: ViewOptions = {},
) {
  const model = buildModel(nodes, conns);
  const calls: Calls = { nodes: [], connections: [], ports: 0 };
  const painters = createPainterRegistries();
  painters.nodes.register("t", {
    paint(ctx, input) {
      calls.nodes.push({
        id: input.node.id,
        title: input.detail.title,
        selected: input.state.selected,
        hovered: input.state.hovered,
      });
      const b = input.bounds;
      ctx.fillStyle = RED;
      ctx.fillRect(b.x, b.y, b.w, b.h);
    },
  });
  painters.nodes.register("pic", {
    paint(_ctx, input) {
      input.assets.drawAsset(input.node.id, input.bounds);
    },
  });
  painters.nodes.register("boom", {
    paint() {
      throw new Error("painter fault");
    },
  });
  painters.portGlyphs.register("k", { paint: () => void calls.ports++ });
  painters.connections.register("default", {
    paint: (_ctx, input) =>
      void calls.connections.push({
        id: input.connection.id,
        selected: input.selected,
      }),
  });
  const view = mountView(makeHost(600, 400), {
    model,
    painters,
    input: false,
    ...options,
  });
  cleanup(() => view.dispose());
  const clear = (): void => {
    calls.nodes.length = 0;
    calls.connections.length = 0;
    calls.ports = 0;
  };
  return { model, view, calls, clear };
}

/** The IDs painted, each once, in order. */
const ids = (painted: readonly { id: string }[]): string[] =>
  [...new Set(painted.map((p) => p.id))].sort();

/** A node that draws the picture its ID names. */
function picNode(id: string, x: number): NodeSpec {
  return { id, x, y: 0, ...big, type: "pic" };
}

async function readImage(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2d context");
  ctx.drawImage(bitmap, 0, 0);
  return (x: number, y: number) => [
    ...ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data,
  ];
}

function distance(pixel: readonly number[], color: string): number {
  const n = Number.parseInt(color.slice(1), 16);
  const rgb = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return Math.max(...rgb.map((c, i) => Math.abs(c - (pixel[i] ?? 0))));
}

const never = (): Promise<AssetSource> => new Promise(() => {});

describe("PNG export of the graph", () => {
  it("a view zoomed out so far that titles and ports are hidden exports every node with titles and ports, and keeps its viewport", async () => {
    const { view, calls, clear } = setup(
      [twoPortNode("a", 0, 0, big), twoPortNode("b", 600, 0, big)],
      [["ab", "a", "aR", "b", "bL"]],
      { initialViewport: { zoom: 0.05, panX: 300, panY: 200 } },
    );
    await frames();
    const before = view.viewport.get();
    clear();
    const result = await view.exportImage({ scale: 1 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // Painters run twice: once to measure what they draw, once for the image.
    expect(ids(calls.nodes)).toEqual(["a", "b"]);
    expect(calls.nodes.every((n) => n.title)).toBe(true);
    expect(calls.ports).toBe(8);
    expect(ids(calls.connections)).toEqual(["ab"]);
    expect(view.viewport.get()).toEqual(before);
    // 800 wide and 100 high, with 16 of padding on each side, at least.
    expect(result.value.width).toBeGreaterThanOrEqual(832);
    expect(result.value.height).toBeGreaterThanOrEqual(132);
    const at = await readImage(result.value.blob);
    const mid = result.value.height / 2;
    expect(distance(at(result.value.width * 0.1, mid), RED)).toBeLessThan(8);
    expect(distance(at(result.value.width / 2, mid), RED)).toBeGreaterThan(64);
    expect(result.value.missing).toEqual({
      overlays: [],
      assets: [],
      painters: [],
    });
  });

  it("the scale gives image pixels per world unit", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    const one = await view.exportImage({ scale: 1 });
    const three = await view.exportImage({ scale: 3 });
    expect(one.ok && three.ok).toBe(true);
    if (!one.ok || !three.ok) return;
    expect(Math.abs(three.value.width - 3 * one.value.width)).toBeLessThan(4);
  });

  it("the selection exports the selected nodes and the connection between them, without selection marks, and nothing else", async () => {
    const { view, calls, clear } = setup(
      [
        twoPortNode("a", 0, 0, big),
        twoPortNode("b", 400, 0, big),
        twoPortNode("c", 800, 400, big),
      ],
      [
        ["ab", "a", "aR", "b", "bL"],
        ["bc", "b", "bR", "c", "cL"],
      ],
    );
    view.selection.replace([selNode("a"), selNode("b")]);
    await frames();
    clear();
    const all = await view.exportImage({ scale: 1 });
    clear();
    const result = await view.exportImage({ area: "selection", scale: 1 });
    expect(all.ok && result.ok).toBe(true);
    if (!all.ok || !result.ok) return;
    expect(ids(calls.nodes)).toEqual(["a", "b"]);
    expect(calls.nodes.some((n) => n.selected || n.hovered)).toBe(false);
    expect(ids(calls.connections)).toEqual(["ab"]);
    expect(calls.connections.some((c) => c.selected)).toBe(false);
    expect(result.value.height).toBeLessThan(all.value.height - 300);
    // The selection is unchanged.
    expect(view.selection.state().nodes.length).toBe(2);
  });

  it("the content covers what painters draw past a node's bounds, so a wide title is not cut", async () => {
    const { model, view } = setup([twoPortNode("a", 0, 0, big)]);
    // A bar 600 wide under a node 200 wide, as a long title under a small symbol.
    view.painters.nodes.register("wide", {
      paint(ctx, input) {
        const b = input.bounds;
        ctx.fillStyle = RED;
        ctx.fillRect(b.x + b.w / 2 - 300, b.y + b.h + 4, 600, 12);
      },
    });
    model.submit({
      ops: [
        {
          op: "add",
          entity: "node",
          record: {
            ...(model.reader.getNode(nodeId("a")) as NodeRecord),
            id: nodeId("w"),
            type: "wide",
            ports: [],
            position: { x: 0, y: 400 },
          },
        },
      ],
    });
    const result = await view.exportImage({
      scale: 1,
      background: "transparent",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    // 600 of bar and 16 of padding on each side; measuring rounds outward by a few units.
    expect(result.value.width).toBeGreaterThanOrEqual(632);
    expect(result.value.width).toBeLessThan(660);
    const at = await readImage(result.value.blob);
    let left = -1;
    let right = -1;
    for (let x = 0; x < result.value.width; x++) {
      const column = Array.from({ length: result.value.height }, (_, y) =>
        at(x, y),
      );
      if (column.some((p) => distance(p, RED) < 8 && (p[3] ?? 0) > 200)) {
        if (left < 0) left = x;
        right = x;
      }
    }
    // The whole bar is in the image, with padding left on both sides.
    expect(left).toBeGreaterThanOrEqual(16);
    expect(result.value.width - 1 - right).toBeGreaterThanOrEqual(16);
    expect(right - left + 1).toBeGreaterThanOrEqual(598);
  });

  it("the title under an image symbol, wider than its picture, is whole in the image", async () => {
    const geometry = createGeometryRegistry();
    geometry.register("symbol", createImageSymbolGeometry());
    const { model, view } = setup([], [], { geometry });
    view.painters.nodes.register("symbol", createImageSymbolPainter());
    const title = "A title much wider than its small symbol";
    model.submit({
      ops: [
        {
          op: "add",
          entity: "node",
          record: mkNode("s", {
            type: "symbol",
            title,
            position: { x: 0, y: 0 },
            size: { width: 40, height: 40 },
          }),
        },
      ],
    });
    const result = await view.exportImage({ scale: 1 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    ctx.font = view.theme().font;
    const text = ctx.measureText(title).width;
    expect(text).toBeGreaterThan(100);
    expect(result.value.width).toBeGreaterThanOrEqual(Math.ceil(text) + 32);
  });

  it("the visible area is exported as it is, without growing", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    await frames();
    const result = await view.exportImage({ area: "view", scale: 1 });
    expect(result.ok && [result.value.width, result.value.height]).toEqual([
      600, 400,
    ]);
  });

  it("a transparent background leaves the pixels outside the entities transparent; the theme's is its colour without the grid", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    const clear = await view.exportImage({ background: "transparent" });
    const themed = await view.exportImage();
    expect(clear.ok && themed.ok).toBe(true);
    if (!clear.ok || !themed.ok) return;
    const a = await readImage(clear.value.blob);
    expect(a(2, 2)[3]).toBe(0);
    const b = await readImage(themed.value.blob);
    for (const [x, y] of [
      [2, 2],
      [themed.value.width - 3, 5],
      [9, themed.value.height - 3],
    ] as const) {
      const pixel = b(x, y);
      expect(pixel[3]).toBe(255);
      expect(distance(pixel, DEFAULT_THEME.backgroundColor)).toBeLessThan(3);
    }
  });
});

describe("exports wait for pictures", () => {
  it("a picture still loading when the export starts is in the image", async () => {
    // Every call waits until the test lets the pictures arrive: the view's and the export's.
    const waiting: (() => void)[] = [];
    const { view } = setup([picNode("slow", 0)], [], {
      assets: {
        resolve: () =>
          new Promise<AssetSource>((resolve) => {
            waiting.push(() =>
              resolve({ kind: "svg", text: solidSvg(20, 10, "#0000ff") }),
            );
          }),
      },
    });
    const pending = view.exportImage({ background: "transparent" });
    await frames(2);
    expect(waiting.length).toBeGreaterThan(0);
    for (const release of waiting) release();
    const result = await pending;
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const at = await readImage(result.value.blob);
    const pixel = at(result.value.width / 2, result.value.height / 2);
    expect(distance(pixel, "#0000ff")).toBeLessThan(8);
    expect(result.value.missing.assets).toEqual([]);
  });

  it("a picture that has not loaded when the time limit passes is listed, and the export still finishes", async () => {
    const { view } = setup([picNode("never", 0)], [], {
      assets: { resolve: never },
    });
    const t0 = performance.now();
    const result = await view.exportImage({ timeoutMs: 150 });
    expect(performance.now() - t0).toBeLessThan(2_000);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.missing.assets).toEqual(["never"]);
  });

  it("loading pictures for an export leaves the view's cached pictures in place", async () => {
    let resolves = 0;
    const { view } = setup([picNode("pic", 0)], [], {
      assets: {
        resolve: async () => {
          resolves++;
          return { kind: "svg", text: solidSvg(20, 10, "#00ff00") };
        },
      },
    });
    await until(() => view.assets.status("pic") === "ready");
    await frames();
    const before = view.assets.stats();
    const result = await view.exportImage({ scale: 4 });
    expect(result.ok).toBe(true);
    const after = view.assets.stats();
    expect(after.cacheEntries).toBe(before.cacheEntries);
    expect(after.cacheBytes).toBe(before.cacheBytes);
    expect(after.resolves).toBe(before.resolves);
    // The export asked the resolver once more, with a service of its own.
    expect(resolves).toBe(2);
  });

  it("an export loads pictures with the resolver the view has now", async () => {
    const { view } = setup([picNode("pic", 0)], [], {
      assets: { resolve: never },
    });
    view.assets.setResolver(async () => ({
      kind: "svg",
      text: solidSvg(20, 10, "#00ff00"),
    }));
    const swapped = await view.exportImage({ timeoutMs: 2_000 });
    expect(swapped.ok && swapped.value.missing.assets).toEqual([]);
    view.assets.setResolver(undefined);
    const none = await view.exportImage({ timeoutMs: 2_000 });
    expect(none.ok && none.value.missing.assets).toEqual(["pic"]);
  });

  it("an export waiting for a picture ends when the view is disposed", async () => {
    const { view } = setup([picNode("never", 0)], [], {
      assets: { resolve: never },
    });
    const pending = view.exportImage({ timeoutMs: 10_000 });
    const t0 = performance.now();
    setTimeout(() => view.dispose(), 50);
    const result = await pending;
    expect(performance.now() - t0).toBeLessThan(2_000);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.code).toBe("disposed");
  });
});

describe("exports report what is missing", () => {
  it("lists a node in the area with HTML content, a picture that failed and an entity whose painter threw", async () => {
    const { view } = setup(
      [
        twoPortNode("a", 0, 0, big),
        picNode("bad", 400),
        twoPortNode("x", 800, 0, { ...big, type: "boom" }),
        twoPortNode("far", 0, 2000, big),
      ],
      [],
      {
        assets: {
          resolve: async () => {
            throw new Error("not found");
          },
        },
      },
    );
    const inside = document.createElement("div");
    inside.textContent = "content";
    view.overlay.attach(inside, { kind: "node", node: nodeId("a") });
    const outside = document.createElement("div");
    outside.textContent = "content";
    view.overlay.attach(outside, { kind: "node", node: nodeId("far") });
    view.selection.replace([selNode("a"), selNode("bad"), selNode("x")]);
    const result = await view.exportImage({ area: "selection" });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.missing).toEqual({
      overlays: ["a"],
      assets: ["bad"],
      painters: ["x"],
    });
  });

  it("HTML content that is hidden is not listed", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    const el = document.createElement("div");
    view.overlay
      .attach(el, { kind: "node", node: nodeId("a") })
      .setVisible(false);
    const result = await view.exportImage();
    expect(result.ok && result.value.missing.overlays).toEqual([]);
  });
});

describe("impossible exports are rejected", () => {
  it("exporting the selection while nothing is selected is rejected as having nothing to export", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    const result = await view.exportImage({ area: "selection" });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.code).toBe("nothing-to-export");
  });

  it("an empty graph is rejected as having nothing to export", async () => {
    const { view } = setup([]);
    const result = await view.exportImage();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.code).toBe("nothing-to-export");
  });

  it("an image over the size limit is rejected with the largest scale that fits, and that scale works", async () => {
    const { view } = setup([
      twoPortNode("a", 0, 0, big),
      twoPortNode("b", 20_000, 0, big),
    ]);
    const result = await view.exportImage({ scale: 2 });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.rejection.code).toBe("image-too-large");
    const largest = result.rejection.largestScale;
    expect(largest).toBeGreaterThan(0.5);
    expect(largest).toBeLessThan(1);
    const fitting = await view.exportImage({ scale: largest ?? 0 });
    expect(fitting.ok).toBe(true);
    if (fitting.ok) expect(fitting.value.width).toBeLessThanOrEqual(16_384);
  });

  it("a disposed view rejects an export", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    view.dispose();
    const result = await view.exportImage();
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.rejection.code).toBe("disposed");
  });

  it("a scale that is not a positive number is rejected", async () => {
    const { view } = setup([twoPortNode("a", 0, 0, big)]);
    for (const scale of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const result = await view.exportImage({ scale });
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.rejection.code).toBe("out-of-range");
    }
  });
});
