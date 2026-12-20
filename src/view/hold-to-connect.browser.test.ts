/// <reference types="@vitest/browser-playwright" />
import { describe, expect, it } from "vitest";
import {
  type ConnectionValidator,
  type ConnectionVerdict,
  createDefaultConnectionPolicy,
  createGraphModel,
  type GraphModelOptions,
  nodeId,
  rejectionOf,
} from "../core/index.js";
import {
  type ConnSpec,
  graphOps,
  type NodeSpec,
} from "../core/space/scene/scene-fixtures.js";
import {
  cleanupScope,
  frames,
  makeHost,
  pixelAt,
  selConn,
  until,
} from "./browser-support.js";
import type { ConnectionRejectedEvent } from "./index.js";
import { key, mouse } from "./interact/input/input-test-support.js";
import type { InteractionOptionsInput } from "./interact/tools/interaction-options.js";
import { mountView } from "./mount-view.js";

const cleanup = cleanupScope();

const WIRE = [255, 136, 0] as const;
const PICK = [0, 0, 255] as const;
const HOLD_MS = 150;

/** An 80x60 box centred at (x, 150) with two ports on its left or right side. */
const box = (id: string, x: number, side: "L" | "R"): NodeSpec => ({
  id,
  x,
  y: 150,
  w: 80,
  h: 60,
  ports: ["1", "2"].map((n) => ({
    id: `${id}${n}`,
    placement: { x: side === "L" ? 0 : 1, y: n === "1" ? 0.2 : 0.8 },
  })),
});

/** The same with one port in the middle of the side. */
const single = (id: string, x: number, side: "L" | "R"): NodeSpec => ({
  ...box(id, x, side),
  ports: [{ id: `${id}1`, placement: { x: side === "L" ? 0 : 1, y: 0.5 } }],
});

async function setup(
  over: {
    nodes?: readonly NodeSpec[];
    connections?: readonly ConnSpec[];
    model?: GraphModelOptions;
    options?: InteractionOptionsInput;
  } = {},
) {
  const model = createGraphModel(over.model);
  model.submit(
    {
      ops: graphOps(
        over.nodes ?? [single("a", 200, "R"), single("b", 400, "L")],
        over.connections,
      ),
    },
    { history: "skip" },
  );
  const view = mountView(makeHost(800, 400), {
    model,
    theme: { connectionColor: "#ff8800", selectionColor: "#0000ff" },
    input: {
      platform: "other",
    },
    interaction: {
      snapMode: "free",
      portSnapping: {},
      holdToConnect: { holdMs: HOLD_MS },
      ...over.options,
    },
  });
  cleanup(() => view.dispose());
  const rejected: ConnectionRejectedEvent[] = [];
  view.on("connection-rejected", (e) => rejected.push(e));
  await frames(3);
  const at = (id: string) => model.reader.getNode(nodeId(id))?.position;
  const wires = () =>
    model.reader.connections().map((c) => c.ends.map((e) => e.port as string));
  return { model, view, at, wires, rejected, pointer: mouse(view) };
}
type Setup = Awaited<ReturnType<typeof setup>>;

/** Drag `a` next to `b`: its right side ends 5 units short of b's left side at x = 360. */
function approach({ pointer }: Setup) {
  pointer.down(200, 150);
  pointer.move(260, 150);
  pointer.move(315, 152);
}

const near = (
  canvas: HTMLCanvasElement,
  x: number,
  y: number,
  [r, g, b]: readonly [number, number, number],
) => {
  const p = pixelAt(canvas, x, y);
  return (
    p[3] > 200 &&
    Math.abs(p[0] - r) < 30 &&
    Math.abs(p[1] - g) < 30 &&
    Math.abs(p[2] - b) < 30
  );
};

describe("connect on release", () => {
  it("drag, hold and release joins the ports in one edit, and one undo reverts the move and the connection", async () => {
    const s = await setup();
    approach(s);
    const { interaction } = s.view.canvases;
    // The port fills with the selection colour without any further pointer event.
    await until(() => near(interaction, 360, 150, PICK));
    s.pointer.up(315, 152);
    await frames(3);
    expect(s.at("a")).toEqual({ x: 320, y: 150 });
    expect(s.wires()).toEqual([["a1", "b1"]]);
    expect(s.model.historyState().undoLabel).toBe("Move and connect");
    s.model.undo();
    expect(s.at("a")).toEqual({ x: 200, y: 150 });
    expect(s.wires()).toEqual([]);
  });

  it("a confirmed pair stays joined while the node is pulled away: its wire shows before the release makes it", async () => {
    const s = await setup();
    approach(s);
    const { interaction } = s.view.canvases;
    await until(() => near(interaction, 360, 150, PICK));
    s.pointer.move(215, 152);
    await frames(3);
    // The node is drawn at x = 215, its port at 255; the preview draws at three quarters.
    const [r, g, b, a] = pixelAt(interaction, 300, 151);
    expect(a).toBeGreaterThan(100);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThan(b);
    expect(s.wires()).toEqual([]);
    s.pointer.up(215, 152);
    await frames(3);
    expect(s.at("a")).toEqual({ x: 215, y: 152 });
    expect(s.wires()).toEqual([["a1", "b1"]]);
    s.model.undo();
    expect(s.wires()).toEqual([]);
    expect(s.at("a")).toEqual({ x: 200, y: 150 });
  });

  it("releasing before the hold has elapsed connects nothing", async () => {
    const s = await setup({ options: { holdToConnect: { holdMs: 5000 } } });
    approach(s);
    await frames(5);
    s.pointer.up(315, 152);
    await frames(3);
    expect(s.at("a")).toEqual({ x: 320, y: 150 });
    expect(s.wires()).toEqual([]);
    // Touching ports without a connection show no joint mark.
    expect(near(s.view.canvases.scene, 360, 150, WIRE)).toBe(false);
  });

  it("two matching pairs connect both", async () => {
    const s = await setup({ nodes: [box("a", 200, "R"), box("b", 400, "L")] });
    approach(s);
    await until(() => near(s.view.canvases.interaction, 360, 132, PICK));
    s.pointer.up(315, 152);
    expect(s.wires()).toEqual([
      ["a1", "b1"],
      ["a2", "b2"],
    ]);
  });

  it("one matching pair beside a rejected one connects nothing and shows the reason", async () => {
    const s = await setup({
      nodes: [box("a", 200, "R"), box("b", 400, "L")],
      options: { holdToConnect: { holdMs: 0 } },
      model: {
        connectionPolicy: createDefaultConnectionPolicy({
          compatible: (a, b) =>
            [a, b].some((p) => p.id === "b2") ? "Wrong medium" : true,
        }),
      },
    });
    approach(s);
    await frames(3);
    const { interaction } = s.view.canvases;
    expect(near(interaction, 360, 132, PICK)).toBe(false);
    // The callout opens 16 pixels below the rejected port at y = 168; nothing else is there.
    expect(pixelAt(interaction, 352, 190)[3]).toBeGreaterThan(200);
    s.pointer.up(315, 152);
    await frames(3);
    expect(s.at("a")).toEqual({ x: 320, y: 150 });
    expect(s.wires()).toEqual([]);
  });
});

describe("collapsed wire, and moving joined nodes apart", () => {
  it("joined ports show a mark and no wire, the selection rings the mark, and pulling the node away shows the wire with the same ID", async () => {
    const s = await setup({
      nodes: [single("a", 320, "R"), single("b", 400, "L")],
      connections: [["w", "a", "a1", "b", "b1"]],
    });
    const { scene } = s.view.canvases;
    expect(near(scene, 360, 150, WIRE)).toBe(true);
    const ringed = () =>
      [5, 5.5, 6, 6.5, 7].some((r) => near(scene, 360, 150 - r, PICK));
    expect(ringed()).toBe(false);
    s.view.selection.replace([selConn("w")]);
    await frames(3);
    expect(ringed()).toBe(true);
    s.view.selection.clear();

    s.pointer.drag([310, 150], [210, 150]);
    await frames(3);
    expect(s.at("a")).toEqual({ x: 220, y: 150 });
    expect(s.model.reader.connections().map((c) => c.id)).toEqual(["w"]);
    // The wire runs from x = 260 to x = 360.
    expect(near(scene, 310, 150, WIRE)).toBe(true);
  });
});

describe("ports that are already connected", () => {
  it("put together, they hide the wire and show no message", async () => {
    const s = await setup({
      connections: [["w", "a", "a1", "b", "b1"]],
      options: { holdToConnect: { holdMs: 0 } },
    });
    approach(s);
    await frames(3);
    const { interaction } = s.view.canvases;
    // Where the callout of a rejected pair opens, below the port and over neither node's text.
    const drawn = [352, 365].map((x) => pixelAt(interaction, x, 190));
    for (const p of drawn) expect(p[3]).toBe(0);
    s.pointer.up(315, 152);
    await frames(3);
    expect(s.wires()).toEqual([["a1", "b1"]]);
    expect(near(s.view.canvases.scene, 360, 150, WIRE)).toBe(true);
    expect(s.rejected).toEqual([]);
  });
});

describe("hold to connect under pending validation", () => {
  function slow() {
    const calls: { answer(v: ConnectionVerdict): Promise<void> }[] = [];
    const connectionValidator: ConnectionValidator = () =>
      new Promise((resolve) => {
        calls.push({
          answer: async (v) => {
            resolve(v);
            await new Promise((r) => setTimeout(r, 0));
          },
        });
      });
    return { calls, model: { connectionValidator } };
  }

  it("an answer that arrives after the hold confirms, and the release connects", async () => {
    const { calls, model } = slow();
    const s = await setup({
      model,
      options: { holdToConnect: { holdMs: 0 } },
    });
    approach(s);
    await frames(3);
    const { interaction } = s.view.canvases;
    expect(near(interaction, 360, 150, PICK)).toBe(false);
    expect(calls).toHaveLength(1);
    await calls[0]?.answer({ valid: true });
    await frames(3);
    expect(near(interaction, 360, 150, PICK)).toBe(true);
    s.pointer.up(315, 152);
    expect(s.wires()).toEqual([["a1", "b1"]]);
  });

  it("a rejecting answer raises connection-rejected and the release only moves", async () => {
    const { calls, model } = slow();
    const s = await setup({
      model,
      options: { holdToConnect: { holdMs: 0 } },
    });
    approach(s);
    await calls[0]?.answer({
      valid: false,
      rejection: rejectionOf("backend-rejected", "Not these two"),
    });
    expect(s.rejected.map((e) => [e.source, e.rejection.message])).toEqual([
      ["gesture", "Not these two"],
    ]);
    s.pointer.up(315, 152);
    expect(s.wires()).toEqual([]);
    expect(s.at("a")).toEqual({ x: 320, y: 150 });
  });

  it("locking the view ends the gesture with nothing committed, and a late answer changes nothing", async () => {
    const { calls, model } = slow();
    const s = await setup({ model });
    approach(s);
    s.view.setLocked(true);
    await calls[0]?.answer({ valid: true });
    s.pointer.up(315, 152);
    await frames(3);
    expect(s.wires()).toEqual([]);
    expect(s.at("a")).toEqual({ x: 200, y: 150 });
    expect(s.rejected).toEqual([]);
  });

  it("Escape during a confirmed hold commits nothing", async () => {
    const s = await setup({ options: { holdToConnect: { holdMs: 0 } } });
    approach(s);
    key(s.view.element, "Escape");
    s.pointer.up(315, 152);
    expect(s.wires()).toEqual([]);
    expect(s.at("a")).toEqual({ x: 200, y: 150 });
  });
});
