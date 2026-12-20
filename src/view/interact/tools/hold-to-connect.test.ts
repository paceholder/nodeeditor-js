import { describe, expect, it } from "vitest";
import {
  type BackendAnswer,
  type ConnectionValidator,
  type ConnectionVerdict,
  createCounterIdGenerator,
  createDefaultConnectionPolicy,
  createSyncedModel,
  exportSnapshot,
  nodeId,
  rejectionOf,
} from "../../../core/index.js";
import {
  buildModel,
  type NodeSpec,
} from "../../../core/space/scene/scene-fixtures.js";
import {
  createToolHarness,
  type HarnessOptions,
  type ToolHarness,
} from "../../test-support/tool-harness.js";
import type { InteractionOptionsInput } from "./interaction-options.js";

/** A 40x40 node centred at (x, y) with two ports on each side, 10 above and below its middle. */
const box = (id: string, x: number, y: number): NodeSpec => ({
  id,
  x,
  y,
  w: 40,
  h: 40,
  ports: ["L1", "L2", "R1", "R2"].map((p) => ({
    id: id + p,
    placement: { x: p[0] === "L" ? 0 : 1, y: p[1] === "1" ? 0.25 : 0.75 },
  })),
});

/** A 40x20 node with one port on its left or right side. */
const single = (id: string, x: number, side: "L" | "R"): NodeSpec => ({
  id,
  x,
  y: 0,
  ports: [{ id: id + side, placement: { x: side === "L" ? 0 : 1, y: 0.5 } }],
});

const ON: InteractionOptionsInput = {
  snapMode: "free",
  portSnapping: {},
  holdToConnect: {},
};

/** Ports whose IDs are listed accept nothing. */
const closed = (...ids: string[]) =>
  createDefaultConnectionPolicy({
    compatible: (a, b) =>
      [a, b].some((p) => ids.includes(p.id)) ? "closed port" : true,
  });

/** `a` at 0 with its port at x = 20 and `b` at 200 with its port at x = 180. */
const pair = (over: HarnessOptions = {}) =>
  createToolHarness({
    nodes: [single("a", 0, "R"), single("b", 200, "L")],
    options: ON,
    ...over,
  });

/** Two ports of `a` meet two ports of `b`. */
const twoPairs = (...rejected: string[]) =>
  createToolHarness({
    nodes: [box("a", 0, 0), box("b", 200, 0)],
    options: ON,
    modelOptions: { connectionPolicy: closed(...rejected) },
  });

/** Press `a` and bring it to 4 units short of `b`, inside the snapping radius, at `time`. */
function approach(h: ToolHarness, time = 100): void {
  h.down({ x: 0, y: 0 }, { time: 0 });
  h.move({ x: 60, y: 0 }, { time: 50 });
  h.move({ x: 156, y: 0 }, { time });
}

const tick = (h: ToolHarness, time: number) => h.send({ type: "tick", time });

const held = (h: ToolHarness) => {
  const p = h.log.previews.at(-1);
  return p?.kind === "move" ? p.held : undefined;
};
const joined = (h: ToolHarness) => {
  const p = h.log.previews.at(-1);
  return (p?.kind === "move" && p.joined) || [];
};
const confirmed = (h: ToolHarness) => joined(h).length > 0;
const states = (h: ToolHarness) => held(h)?.map((p) => p.evaluation.state);
const at = (h: ToolHarness, id = "a") =>
  h.model.reader.getNode(nodeId(id))?.position;
const wires = (h: ToolHarness) =>
  h.model.reader.connections().map((c) => c.ends.map((e) => e.port as string));

describe("hold to connect", () => {
  it("confirms an accepted pair once it has been held for the confirmation time, and not before", () => {
    const h = pair();
    approach(h, 100);
    expect(states(h)).toEqual(["compatible"]);
    tick(h, 499);
    expect(confirmed(h)).toBe(false);
    tick(h, 500);
    expect(confirmed(h)).toBe(true);
  });

  it("confirms on entry with a confirmation time of zero", () => {
    const h = pair({ options: { ...ON, holdToConnect: { holdMs: 0 } } });
    approach(h);
    expect(confirmed(h)).toBe(true);
  });

  it("holds nothing without port snapping, and never asks the policy", () => {
    let asked = 0;
    const connectionPolicy = createDefaultConnectionPolicy({
      compatible: () => {
        asked++;
        return true;
      },
    });
    const h = pair({
      options: { snapMode: "free", holdToConnect: {} },
      modelOptions: { connectionPolicy },
    });
    approach(h);
    expect(asked).toBe(0);
    expect(held(h)).toBeUndefined();
    expect(h.router.needsTicks()).toBe(false);
    tick(h, 5000);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("a rejected pair never confirms and shows its reason", () => {
    const h = pair({ modelOptions: { connectionPolicy: closed("bL") } });
    approach(h);
    tick(h, 10_000);
    expect(states(h)).toEqual(["incompatible"]);
    expect(held(h)?.[0]?.evaluation.reason).toContain("closed port");
    expect(confirmed(h)).toBe(false);
  });

  it("wants frames only while it waits: not away from ports, nor once confirmed or released", () => {
    const h = pair();
    h.down({ x: 0, y: 0 }, { time: 0 });
    h.move({ x: 60, y: 0 }, { time: 50 });
    expect(h.router.needsTicks()).toBe(false);
    h.move({ x: 156, y: 0 }, { time: 100 });
    expect(h.router.needsTicks()).toBe(true);
    tick(h, 200);
    tick(h, 700);
    expect(h.router.needsTicks()).toBe(false);
    h.up({ x: 156, y: 0 });
    expect(h.router.needsTicks()).toBe(false);
  });
});

describe("the progress of a hold", () => {
  const progress = (h: ToolHarness) => {
    const p = h.log.previews.at(-1);
    return p?.kind === "move" ? p.heldProgress : undefined;
  };

  it("grows with every frame from 0 to the confirmation, and starts over with another hold", () => {
    const h = pair();
    approach(h, 100);
    expect(progress(h)).toBe(0);
    tick(h, 90);
    expect(progress(h)).toBe(0);
    tick(h, 200);
    expect(progress(h)).toBe(0.25);
    tick(h, 400);
    expect(progress(h)).toBe(0.75);
    tick(h, 500);
    expect(confirmed(h)).toBe(true);
    expect(progress(h)).toBeUndefined();
  });

  it("is not shown, and no frame is drawn, while a pair is rejected", () => {
    const h = pair({ modelOptions: { connectionPolicy: closed("bL") } });
    approach(h);
    const drawn = h.log.previews.length;
    tick(h, 200);
    tick(h, 5000);
    expect(progress(h)).toBeUndefined();
    expect(h.log.previews).toHaveLength(drawn);
  });
});

describe("opt-in and suppressible", () => {
  it("off, which is the default, previews plain outlines, wants no frames and only moves", () => {
    const h = pair({ options: { snapMode: "free", portSnapping: {} } });
    approach(h);
    const p = h.log.previews.at(-1);
    expect(p?.kind === "move" && p.snaps).toEqual([
      { x: 180, y: 0, moving: "aR", target: "bL" },
    ]);
    expect(held(h)).toBeUndefined();
    expect(h.router.needsTicks()).toBe(false);
    h.up({ x: 156, y: 0 }, { time: 5000 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(wires(h)).toEqual([]);
  });

  it("Alt suppresses it for the drag, a confirmed hold included", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    expect(confirmed(h)).toBe(true);
    h.move({ x: 156, y: 0 }, { time: 710, modifiers: { alt: true } });
    expect(held(h)).toBeUndefined();
    h.up({ x: 156, y: 0 }, { modifiers: { alt: true } });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 156, y: 0 });
  });

  const ALT = { shift: false, alt: true, mod: false };

  it("Alt pressed without a pointer move suppresses it at once, and releasing Alt brings it back", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    h.key("Alt", "key-down", ALT, 800);
    expect(confirmed(h)).toBe(false);
    h.key("Alt", "key-up", undefined, 900);
    expect(confirmed(h)).toBe(true);
    h.key("Alt", "key-down", ALT, 1000);
    h.up({ x: 156, y: 0 }, { modifiers: ALT });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 156, y: 0 });
  });

  it("Alt that only the release reports suppresses it too", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    h.up({ x: 156, y: 0 }, { modifiers: ALT });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 156, y: 0 });
  });

  it("a hold starts over when Alt is let go", () => {
    const h = pair();
    approach(h, 100);
    h.key("Alt", "key-down", ALT, 300);
    expect(h.router.needsTicks()).toBe(false);
    h.key("Alt", "key-up", undefined, 5000);
    tick(h, 5399);
    expect(confirmed(h)).toBe(false);
    tick(h, 5400);
    expect(confirmed(h)).toBe(true);
  });
});

describe("a commit the backend rejects", () => {
  it("leaves neither the move nor the connection", async () => {
    const rejection = rejectionOf("backend-rejected", "Not now");
    let answer: ((a: BackendAnswer) => void) | undefined;
    const model = createSyncedModel({
      idGenerator: createCounterIdGenerator(),
      onSubmit: () => new Promise((resolve) => (answer = resolve)),
    });
    const seed = buildModel([single("a", 0, "R"), single("b", 200, "L")]);
    const loaded = model.syncGraph(exportSnapshot(seed));
    expect(loaded.status).toBe("applied");
    const h = createToolHarness({ model, options: ON });
    approach(h);
    tick(h, 700);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveAndConnect"]);
    expect(wires(h)).toEqual([["aR", "bL"]]);
    answer?.({ status: "rejected", rejection });
    for (let i = 0; i < 8; i++) await Promise.resolve();
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 0, y: 0 });
  });
});

describe("several pairs are not asked about on every move", () => {
  it("asks the policy again only when the pairs or the model change", () => {
    let asked = 0;
    const connectionPolicy = createDefaultConnectionPolicy({
      compatible: () => {
        asked++;
        return true;
      },
    });
    const h = createToolHarness({
      nodes: [box("a", 0, 0), box("b", 200, 0), single("c", 900, "L")],
      options: ON,
      modelOptions: { connectionPolicy },
    });
    approach(h, 100);
    expect(held(h)).toHaveLength(2);
    const first = asked;
    expect(first).toBeGreaterThan(0);
    h.move({ x: 157, y: 0 }, { time: 110 });
    h.move({ x: 158, y: 1 }, { time: 120 });
    expect(asked).toBe(first);
    h.model.moveNodes([{ node: nodeId("c"), position: { x: 901, y: 0 } }]);
    h.move({ x: 157, y: 0 }, { time: 130 });
    expect(asked).toBeGreaterThan(first);
  });
});

describe("hold timing", () => {
  it("small motion inside the zone does not restart the hold", () => {
    const h = pair();
    approach(h, 100);
    h.move({ x: 158, y: 2 }, { time: 200 });
    h.move({ x: 155, y: -1 }, { time: 499 });
    expect(confirmed(h)).toBe(false);
    h.move({ x: 157, y: 1 }, { time: 500 });
    expect(confirmed(h)).toBe(true);
  });

  it("another pair restarts it", () => {
    const h = createToolHarness({
      nodes: [box("a", 0, 0), box("b", 200, 0)],
      options: ON,
    });
    approach(h, 100);
    tick(h, 300);
    const before = held(h)?.length;
    // One port lower: only aR1 now lies on a port, bL2.
    h.move({ x: 158, y: 20 }, { time: 350 });
    expect(before).toBe(2);
    expect(held(h)?.map((p) => [p.moving.port, p.target.port])).toEqual([
      ["aR1", "bL2"],
    ]);
    tick(h, 749);
    expect(confirmed(h)).toBe(false);
    tick(h, 750);
    expect(confirmed(h)).toBe(true);
  });

  it("leaving the zone before the confirmation loses the hold, and coming back starts over", () => {
    const h = pair();
    approach(h, 100);
    h.move({ x: 100, y: 0 }, { time: 300 });
    expect(held(h)).toBeUndefined();
    h.move({ x: 156, y: 0 }, { time: 500 });
    tick(h, 899);
    expect(confirmed(h)).toBe(false);
    h.move({ x: 100, y: 0 }, { time: 910 });
    h.up({ x: 100, y: 0 }, { time: 920 });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 100, y: 0 });
  });
});

describe("a confirmed pair stays joined while the node is pulled away", () => {
  it("connects on release where the node is by then, in one history entry", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    expect(joined(h).map((p) => p.touching)).toEqual([true]);
    h.move({ x: 100, y: 30 }, { time: 800 });
    expect(joined(h).map((p) => p.touching)).toEqual([false]);
    expect(h.router.needsTicks()).toBe(false);
    h.up({ x: 100, y: 30 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveAndConnect"]);
    expect(at(h)).toEqual({ x: 100, y: 30 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
    h.model.undo();
    expect(at(h)).toEqual({ x: 0, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("touching the joined port again neither asks nor reports anything", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    h.move({ x: 100, y: 0 }, { time: 800 });
    h.move({ x: 156, y: 0 }, { time: 900 });
    expect(held(h)).toBeUndefined();
    expect(joined(h).map((p) => p.touching)).toEqual([true]);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
  });

  /** `a` meets `b` on its right, then `c` on its left. */
  const between = (limit?: number) => {
    const room = limit === undefined ? {} : { limit };
    return pair({
      nodes: [
        {
          id: "a",
          x: 0,
          y: 0,
          ports: [
            { id: "aR", placement: { x: 1, y: 0.5 }, ...room },
            { id: "aL", placement: { x: 0, y: 0.5 }, ...room },
          ],
        },
        single("b", 200, "L"),
        single("c", -200, "R"),
        { ...single("d", 200, "L"), y: 200 },
      ],
    });
  };

  it("one drag can join several nodes one after the other", () => {
    const h = between();
    approach(h);
    tick(h, 700);
    h.move({ x: -156, y: 0 }, { time: 800 });
    expect(states(h)).toEqual(["compatible"]);
    tick(h, 1200);
    expect(joined(h).map((p) => p.target.port)).toEqual(["bL", "cR"]);
    h.move({ x: 0, y: 50 }, { time: 1300 });
    h.up({ x: 0, y: 50 });
    expect(wires(h)).toEqual([
      ["aR", "bL"],
      ["aL", "cR"],
    ]);
    h.model.undo();
    expect(wires(h)).toEqual([]);
  });

  it("a port whose last place is taken by a joined pair is full for the next one", () => {
    const h = between(1);
    approach(h);
    tick(h, 700);
    h.move({ x: 156, y: 200 }, { time: 800 });
    tick(h, 5000);
    expect(states(h)).toEqual(["occupied"]);
    h.up({ x: 156, y: 200 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
  });

  it("Escape after pulling away commits nothing", () => {
    const h = pair();
    approach(h);
    tick(h, 700);
    h.move({ x: 100, y: 0 }, { time: 800 });
    h.key("Escape");
    h.up({ x: 100, y: 0 });
    expect(h.log.commits).toEqual([]);
  });
});

describe("ports that are already connected", () => {
  it("are no candidate: no answer is shown, no time is needed and nothing is added", () => {
    const h = pair({ connections: [["w", "a", "aR", "b", "bL"]] });
    approach(h);
    tick(h, 5000);
    expect(held(h)).toBeUndefined();
    expect(h.router.needsTicks()).toBe(false);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(at(h)).toEqual({ x: 160, y: 0 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
  });

  it("do not keep another pair from connecting", () => {
    const h = createToolHarness({
      nodes: [box("a", 0, 0), box("b", 200, 0)],
      // Drawn from the other side: the order of the ends does not matter.
      connections: [["w", "b", "bL1", "a", "aR1"]],
      options: ON,
    });
    approach(h);
    expect(states(h)).toEqual(["compatible"]);
    tick(h, 700);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([
      ["bL1", "aR1"],
      ["aR2", "bL2"],
    ]);
  });
});

describe("connect on release and the atomic commit", () => {
  it("a confirmed release is one command, and one undo reverts the move and the connection", () => {
    const h = pair();
    h.down({ x: 0, y: 0 }, { time: 0 });
    for (let i = 1; i <= 200; i++)
      h.move({ x: (156 * i) / 200, y: 0 }, { time: i });
    tick(h, 1000);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveAndConnect"]);
    expect(h.log.submits[0]?.status).toBe("accepted");
    expect(at(h)).toEqual({ x: 160, y: 0 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
    h.model.undo();
    expect(at(h)).toEqual({ x: 0, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("a release before the hold has elapsed ends at the snapped position and connects nothing", () => {
    const h = pair();
    approach(h, 100);
    tick(h, 300);
    h.up({ x: 156, y: 0 }, { time: 2000 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(at(h)).toEqual({ x: 160, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("ports that touched before the drag can be joined where they are", () => {
    const h = pair({ nodes: [single("a", 160, "R"), single("b", 200, "L")] });
    h.down({ x: 160, y: 0 }, { time: 0 });
    h.move({ x: 164, y: 0 }, { time: 10 });
    tick(h, 600);
    h.up({ x: 164, y: 0 });
    expect(at(h)).toEqual({ x: 160, y: 0 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
  });

  it("pairs that are accepted alone but not together connect nothing, and the last one says why", () => {
    // `a`'s port has room for one wire, and two ports lie on the same point: each pair is
    // accepted alone, both together are not.
    const h = pair({
      nodes: [
        {
          ...single("a", 0, "R"),
          ports: [{ id: "aR", placement: { x: 1, y: 0.5 }, limit: 1 }],
        },
        single("b", 200, "L"),
        single("c", 200, "L"),
      ],
      options: { ...ON, portSnapping: { minAngle: 0 } },
    });
    approach(h);
    tick(h, 700);
    expect(states(h)).toEqual(["compatible", "occupied"]);
    expect(confirmed(h)).toBe(false);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(at(h)).toEqual({ x: 160, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("a snapped position outside the world range connects nothing and moves the node where the snapping mode puts it", () => {
    const EDGE = 1e7;
    // The target port lies 14 units inside the edge and `a`'s port 20 units left of its centre,
    // so putting the two together would need `a` beyond the edge.
    const h = createToolHarness({
      nodes: [
        {
          id: "a",
          x: EDGE - 100,
          y: 0,
          ports: [{ id: "aP", placement: { x: 0, y: 0.5 } }],
        },
        {
          id: "b",
          x: EDGE - 10,
          y: 0,
          ports: [{ id: "bP", placement: { x: 0.4, y: 0.5 } }],
        },
      ],
      options: {
        ...ON,
        portSnapping: { radiusPx: 12, minAngle: 0 },
        holdToConnect: { holdMs: 0 },
      },
    });
    h.down({ x: EDGE - 100, y: 0 });
    h.move({ x: EDGE - 50, y: 0 });
    h.move({ x: EDGE - 1, y: 0 });
    expect(confirmed(h)).toBe(true);
    h.up({ x: EDGE - 1, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(at(h)).toEqual({ x: EDGE - 1, y: 0 });
    expect(wires(h)).toEqual([]);
  });

  it("Escape and lost capture commit nothing, also when confirmed", () => {
    for (const reason of ["escape", "lost-capture"] as const) {
      const h = pair();
      approach(h);
      tick(h, 700);
      if (reason === "escape") h.key("Escape");
      else h.send({ type: "cancel", reason });
      expect(h.log.previews.at(-1)).toBeNull();
      h.up({ x: 156, y: 0 });
      expect(h.log.commits).toEqual([]);
    }
  });

  it("a drop on a group joins it in the same edit", () => {
    const far = { id: "c", x: 120, y: 60 };
    const h = pair({
      nodes: [single("a", 0, "R"), single("b", 200, "L"), far],
    });
    // The frame around `b` and `c` holds the place where `a` meets `b`.
    h.model.groupNodes([nodeId("b"), nodeId("c")]);
    const group = h.model.reader.groups()[0]?.id;
    approach(h);
    tick(h, 700);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits).toMatchObject([
      { kind: "moveAndConnect", membership: [{ node: "a", group }] },
    ]);
    expect(h.model.reader.getNode(nodeId("a"))?.group).toBe(group);
    expect(wires(h)).toEqual([["aR", "bL"]]);
    h.model.undo();
    expect(h.model.reader.getNode(nodeId("a"))?.group).toBeUndefined();
    expect(wires(h)).toEqual([]);
  });
});

describe("connecting several pairs", () => {
  it("connects every pair in one history entry when all are accepted", () => {
    const h = twoPairs();
    approach(h);
    tick(h, 700);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([
      ["aR1", "bL1"],
      ["aR2", "bL2"],
    ]);
    h.model.undo();
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 0, y: 0 });
  });

  it("one rejected pair keeps all of them from confirming, each shows its own state, and the release only moves", () => {
    const h = twoPairs("bL2");
    approach(h);
    tick(h, 5000);
    expect(states(h)).toEqual(["compatible", "incompatible"]);
    expect(confirmed(h)).toBe(false);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 160, y: 0 });
  });

  it("with no accepted pair nothing confirms and the release only moves", () => {
    const h = twoPairs("bL1", "bL2");
    approach(h);
    tick(h, 5000);
    expect(confirmed(h)).toBe(false);
    h.up({ x: 156, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
  });
});

describe("a hold yields to changes of what it will connect", () => {
  it("a target that moves away while the hold runs drops the pair on the next frame without ending the drag", () => {
    const h = pair();
    approach(h);
    h.model.moveNodes([{ node: nodeId("b"), position: { x: 400, y: 0 } }]);
    expect(h.cancellations).toEqual([]);
    tick(h, 300);
    expect(held(h)).toBeUndefined();
    expect(h.router.activeTool).toBe("select-move");
    h.up({ x: 156, y: 0 }, { time: 5000 });
    expect(wires(h)).toEqual([]);
  });
});

describe("hold to connect under pending validation", () => {
  const settle = async () => {
    for (let i = 0; i < 8; i++) await Promise.resolve();
  };

  function validated(nodes = [single("a", 0, "R"), single("b", 200, "L")]) {
    const calls: { answer(verdict: ConnectionVerdict): Promise<void> }[] = [];
    const connectionValidator: ConnectionValidator = () =>
      new Promise((resolve) => {
        calls.push({
          async answer(verdict) {
            resolve(verdict);
            await settle();
          },
        });
      });
    const h = createToolHarness({
      nodes,
      options: ON,
      modelOptions: { connectionValidator },
    });
    return { h, calls };
  }
  const no = rejectionOf("backend-rejected", "Not these two");

  it("asks once, shows the pending state, and a release before the answer only moves", () => {
    const { h, calls } = validated();
    approach(h);
    h.move({ x: 157, y: 0 }, { time: 200 });
    tick(h, 5000);
    expect(calls).toHaveLength(1);
    expect(states(h)).toEqual(["pending"]);
    expect(confirmed(h)).toBe(false);
    h.up({ x: 157, y: 0 });
    expect(h.log.commits.map((c) => c.kind)).toEqual(["moveNodes"]);
    expect(wires(h)).toEqual([]);
  });

  it("asks again when a model change makes an answer out of date", async () => {
    const { h, calls } = validated();
    approach(h, 100);
    await calls[0]?.answer({ valid: true });
    expect(states(h)).toEqual(["compatible"]);
    h.model.updateNode(nodeId("b"), { payload: { rating: 2 } });
    tick(h, 200);
    expect(states(h)).toEqual(["pending"]);
    expect(calls).toHaveLength(2);
  });

  it("an accepting answer after the hold has elapsed confirms at once", async () => {
    const { h, calls } = validated();
    approach(h);
    tick(h, 900);
    await calls[0]?.answer({ valid: true });
    expect(confirmed(h)).toBe(true);
    h.up({ x: 156, y: 0 });
    expect(wires(h)).toEqual([["aR", "bL"]]);
  });

  it("an accepting answer before the hold has elapsed waits for it", async () => {
    const { h, calls } = validated();
    approach(h, 100);
    tick(h, 200);
    await calls[0]?.answer({ valid: true });
    expect(states(h)).toEqual(["compatible"]);
    expect(confirmed(h)).toBe(false);
    tick(h, 500);
    expect(confirmed(h)).toBe(true);
  });

  it("a rejecting answer shows its reason and is reported once", async () => {
    const { h, calls } = validated();
    approach(h);
    await calls[0]?.answer({ valid: false, rejection: no });
    expect(held(h)?.[0]?.evaluation.reason).toBe("Not these two");
    h.move({ x: 157, y: 0 }, { time: 800 });
    tick(h, 5000);
    expect(confirmed(h)).toBe(false);
    expect(h.log.rejections.map((r) => r.message)).toEqual(["Not these two"]);
    h.up({ x: 157, y: 0 });
    expect(wires(h)).toEqual([]);
    expect(at(h)).toEqual({ x: 160, y: 0 });
  });

  it("several pairs are all asked about, keep their order while answers arrive, and confirm with the last", async () => {
    const { h, calls } = validated([box("a", 0, 0), box("b", 200, 0)]);
    approach(h);
    tick(h, 900);
    const order = () => held(h)?.map((p) => p.target.port);
    expect(order()).toEqual(["bL1", "bL2"]);
    expect(calls).toHaveLength(2);
    await calls[1]?.answer({ valid: true });
    expect(order()).toEqual(["bL1", "bL2"]);
    expect(states(h)).toEqual(["pending", "compatible"]);
    expect(confirmed(h)).toBe(false);
    await calls[0]?.answer({ valid: true });
    expect(confirmed(h)).toBe(true);
    expect(calls).toHaveLength(2);
  });

  it("an answer after the gesture ended has no effect", async () => {
    const { h, calls } = validated();
    approach(h);
    tick(h, 900);
    h.up({ x: 156, y: 0 });
    const previews = h.log.previews.length;
    await calls[0]?.answer({ valid: false, rejection: no });
    expect(h.log.previews).toHaveLength(previews);
    expect(h.log.rejections).toEqual([]);
    expect(wires(h)).toEqual([]);
  });
});
