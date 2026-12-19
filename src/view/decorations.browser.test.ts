/**
 * Decorations in a real view: the status border at every detail level, the arrow at a
 * connection's head over an app's own connection painter, an entity drawn because its
 * decoration reaches into view, and selection kept when the policy adds nothing.
 */
import { describe, expect, it } from "vitest";
import {
  type ConnectionDirectionPolicy,
  createGraphModel,
  nodeId,
  portId,
} from "../core/index.js";
import { graphOps, twoPortNode } from "../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selNode,
} from "./browser-support.js";
import { mountView } from "./mount-view.js";
import {
  arrowsAtHeads,
  defaultDecorations,
} from "./render/decorations/decoration-presets.js";
import type { DecorationPolicy } from "./render/decorations/decoration-types.js";
import { createPainterRegistries } from "./render/registries/painters.js";

const cleanup = cleanupScope();
const ERROR = [255, 0, 0] as const;
const WARNING = [0, 255, 0] as const;
const ARROW = [255, 255, 0] as const;
const SELECTION = [0, 0, 255] as const;

/** The end at port aR is the tail, so the arrow sits at bL. */
const aToB: ConnectionDirectionPolicy = ({ ports: [p, q] }) =>
  p.id === portId("aR")
    ? { way: "one", tail: p.id, head: q.id }
    : { way: "one", tail: q.id, head: p.id };

function mount(options: {
  decorations?: DecorationPolicy;
  zoom?: number;
  pan?: { x: number; y: number };
  status?: "error" | "warning";
  connection?: boolean;
}) {
  const model = createGraphModel({ connectionDirection: aToB });
  model.submit({
    ops: graphOps(
      [
        twoPortNode("a", 150, 150, { w: 120, h: 80 }),
        twoPortNode("b", 450, 150, { w: 120, h: 80 }),
      ],
      options.connection === false ? [] : [["c", "a", "aR", "b", "bL"]],
    ),
  });
  if (options.status)
    model.updateNode(nodeId("a"), { status: { level: options.status } });
  const painters = createPainterRegistries();
  // The app's own connection line: thin, so the arrow is told apart from it.
  painters.connections.replace("default", {
    paint(ctx, { path, unit }) {
      ctx.beginPath();
      ctx.moveTo(path.p0.x, path.p0.y);
      ctx.lineTo(path.p1.x, path.p1.y);
      ctx.lineWidth = unit;
      ctx.strokeStyle = "#ffffff";
      ctx.stroke();
    },
  });
  const view = mountView(makeHost(600, 300), {
    model,
    painters,
    ...(options.decorations ? { decorations: options.decorations } : {}),
    initialViewport: {
      zoom: options.zoom ?? 1,
      panX: options.pan?.x ?? 0,
      panY: options.pan?.y ?? 0,
    },
    theme: {
      errorColor: "#ff0000",
      warningColor: "#00ff00",
      connectionColor: "#ffff00",
      selectionColor: "#0000ff",
      backgroundColor: "#000000",
      nodeFill: "#808080",
      nodeStroke: "#808080",
    },
  });
  cleanup(() => view.dispose());
  const rgb = (x: number, y: number) =>
    pixelAt(view.canvases.scene, x, y).slice(0, 3);
  return { model, view, rgb };
}

describe("Node status border", () => {
  it("an error is a solid border in the error colour, at full detail and at the overview level", async () => {
    for (const zoom of [1, 0.1]) {
      const { rgb } = mount({ status: "error", zoom, connection: false });
      await frames(3);
      // The left edge of node a, centred at (150, 150) with a width of 120.
      const x = (150 - 60) * zoom;
      // Away from the middle, where port a's circle covers the edge.
      // Zoomed out the border keeps half its width (about a pixel), smoothed: near the colour.
      const off = zoom === 1 ? 0 : 90;
      const hits = [-30, -20, 20, 30].filter((dy) => {
        const c = rgb(x, 150 * zoom + dy * zoom);
        return [0, 1, 2].every(
          (i) => Math.abs((c[i] ?? 0) - (ERROR[i] ?? 0)) <= off,
        );
      });
      expect(hits.length, `zoom ${zoom}`).toBeGreaterThan(zoom === 1 ? 3 : 0);
    }
  });

  it("a warning is a dashed border in the warning colour", async () => {
    const { rgb } = mount({ status: "warning", connection: false });
    await frames(3);
    const column = Array.from({ length: 60 }, (_, i) => rgb(90, 120 + i));
    const green = column.filter(
      (c) => c[1] === WARNING[1] && c[0] === 0,
    ).length;
    expect(green).toBeGreaterThan(10);
    expect(green).toBeLessThan(55);
  });
});

describe("Decorations drawn after the painters", () => {
  it("the arrow is drawn at the head over the app's own connection painter", async () => {
    const { rgb } = mount({
      decorations: { ...defaultDecorations, connection: arrowsAtHeads },
    });
    await frames(3);
    // The head is at bL, the left edge of b (x 390); the arrow lies just left of it, wider
    // than the one-pixel line.
    const near = rgb(384, 152);
    expect(near).toEqual([...ARROW]);
    const tail = rgb(216, 152);
    expect(tail).not.toEqual([...ARROW]);
  });
});

describe("Decoration reach", () => {
  it("a connection outside the view is drawn when its decoration reaches into it", async () => {
    const reach = 60;
    const { view, rgb } = mount({
      decorations: { connection: () => [{ key: "halo", anchor: "path" }] },
      pan: { x: 0, y: -195 },
    });
    view.painters.decorations.replace("halo", {
      behavesLike: "always",
      reach: () => reach,
      paint(ctx, { place }) {
        if (place.kind !== "path") return;
        ctx.fillStyle = "#ffff00";
        ctx.beginPath();
        ctx.arc(
          place.path.p0.x,
          place.path.p0.y + reach - 5,
          10,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      },
    });
    await frames(3);
    // The wire sits at world y 150, screen y -45; the disc reaches to screen y about 10.
    expect(rgb(210, 5)).toEqual([...ARROW]);
  });
});

describe("Library mechanics are not decorations", () => {
  it("a selected node's own border turns the selection colour, with no glow and no second ring", async () => {
    const { view, rgb } = mount({ decorations: {}, connection: false });
    view.selection.replace([selNode("a")]);
    await frames(3);
    // Node a spans x 90..210; its left edge, away from the port in the middle.
    expect(rgb(90, 175)).toEqual([...SELECTION]);
    // A few pixels outside the canvas is untouched (it is transparent where nothing is
    // drawn): no glow and no second ring.
    const alpha = (x: number) => pixelAt(view.canvases.scene, x, 175)[3] ?? 0;
    for (const x of [87, 85, 83, 81]) expect(alpha(x), `x ${x}`).toBe(0);
  });

  it("with a policy that adds nothing a selected node is still drawn as selected", async () => {
    const { view, rgb } = mount({ decorations: {}, connection: false });
    view.selection.replace([selNode("a")]);
    await frames(3);
    const ring = Array.from({ length: 12 }, (_, i) => rgb(80 + i, 125));
    expect(ring.some((c) => c[2] === SELECTION[2] && c[0] === 0)).toBe(true);
  });
});

describe("A failing decoration policy is contained", () => {
  it("a policy that throws for one node is reported once; the other node keeps its border and the wire its arrow", async () => {
    const { view, rgb } = mount({
      connection: true,
      decorations: {
        node: (input) => {
          if (input.node.id === nodeId("a")) throw new Error("policy bug");
          return [{ key: "status-border", anchor: "outline", data: "error" }];
        },
        connection: arrowsAtHeads,
      },
    });
    const errors: { layer: string }[] = [];
    view.on("paint-error", (e) => void errors.push(e));
    await frames(3);
    view.invalidate("scene");
    await frames(3);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.layer).toBe("scene");
    // Node b's left edge has its border, and the arrow is at its port.
    const border = [-30, -20, 20, 30].some((dy) => {
      const c = rgb(390, 150 + dy);
      return c[0] === ERROR[0] && c[1] === ERROR[1] && c[2] === ERROR[2];
    });
    expect(border).toBe(true);
    expect(rgb(384, 152)).toEqual([...ARROW]);
  });
});
