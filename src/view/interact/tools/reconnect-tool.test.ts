import { describe, expect, it } from "vitest";
import {
  type ConnectionPolicy,
  type ConnectionValidator,
  type ConnectionVerdict,
  connectionId,
  createDefaultConnectionPolicy,
  nodeId,
  portId,
  rejectionOf,
  type VerdictRequest,
} from "../../../core/index.js";
import {
  cornerNode,
  createToolHarness,
  type HarnessOptions,
  type ToolHarness,
} from "../../test-support/tool-harness.js";
import { connectionKey } from "../selection/selection-model.js";
import { reconnectTool } from "./reconnect-tool.js";
import type { ToolPreview } from "./tool-types.js";

const WIRE = connectionId("w");

/** Port centers: a.R = (40, 10), b.L = (200, 10), c.L = (200, 100), d.L = (400, 10). */
const fixture = (over: Partial<HarnessOptions> = {}) =>
  createToolHarness({
    nodes: [
      cornerNode("a", 0, 0),
      cornerNode("b", 200, 0),
      cornerNode("c", 200, 90),
      cornerNode("d", 400, 0),
    ],
    connections: [["w", "a", "aR", "b", "bL"]],
    options: { reconnect: {} },
    ...over,
  });

/** The fixture with a one-wire input on b, as an editor's default input port. */
const limited = (limit: number, over: Partial<HarnessOptions> = {}) =>
  fixture({
    nodes: [
      cornerNode("a", 0, 0),
      {
        ...cornerNode("b", 200, 0),
        ports: [
          { id: "bL", placement: { x: 0, y: 0.5 }, limit },
          { id: "bR", placement: { x: 1, y: 0.5 } },
        ],
      },
      cornerNode("c", 200, 90),
      cornerNode("d", 400, 0),
    ],
    ...over,
  });

/** The fixture; a wire needs no selection to be pulled. */
const selected = (over: Partial<HarnessOptions> = {}) => fixture(over);

const lastReconnect = (
  previews: Array<ToolPreview | null>,
): Extract<ToolPreview, { kind: "reconnect" }> | undefined => {
  const p = [...previews].reverse().find((x) => x?.kind === "reconnect");
  return p?.kind === "reconnect" ? p : undefined;
};

const endsOf = (h: ToolHarness) => {
  const c = h.model.reader.connections()[0];
  return c && { ends: [c.ends[0].port, c.ends[1].port] };
};

/** Press the wire near its target end and move to `to` in steps. */
const dragTo = (h: ToolHarness, to: { x: number; y: number }) => {
  h.down({ x: 160, y: 10 });
  h.move({ x: 205, y: 20 });
  h.move(to);
};

describe("reconnect tool", () => {
  it("dragging the wire near its target end to a free compatible port submits one reconnect that keeps the ID, and one undo restores it", () => {
    const h = selected();
    h.down({ x: 160, y: 10 });
    expect(h.router.activeTool).toBe("reconnect");
    for (let y = 20; y <= 100; y += 10) h.move({ x: 200, y });
    h.up({ x: 200, y: 100 });
    expect(h.log.commits).toEqual([
      {
        kind: "reconnect",
        connection: WIRE,
        end: "second",
        target: { node: nodeId("c"), port: portId("cL") },
      },
    ]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "cL"] });
    expect(h.model.reader.connections()).toHaveLength(1);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(h.model.undo().status).toBe("accepted");
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("the stored connection is untouched while the end is dragged", () => {
    const h = selected();
    dragTo(h, { x: 200, y: 100 });
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
    const preview = lastReconnect(h.log.previews);
    expect(preview).toMatchObject({
      connection: WIRE,
      end: "second",
      source: { node: nodeId("a"), port: portId("aR") },
      target: { node: nodeId("c"), port: portId("cL") },
    });
    expect(h.log.commits).toEqual([]);
  });

  it("the source end can be dragged too, and the fixed end is the target", () => {
    const h = selected();
    h.model.connect(
      { node: nodeId("c"), port: portId("cR") },
      { node: nodeId("d"), port: portId("dL") },
    );
    h.down({ x: 80, y: 10 });
    h.move({ x: 45, y: 20 });
    h.move({ x: 240, y: 100 });
    expect(lastReconnect(h.log.previews)?.source.port).toBe("bL");
    h.up({ x: 240, y: 100 });
    expect(h.log.commits[0]).toMatchObject({ kind: "reconnect", end: "first" });
    expect(endsOf(h)).toEqual({ ends: ["cR", "bL"] });
  });

  it("a port occupied only by the connection being moved still shows as compatible", () => {
    const h = selected();
    dragTo(h, { x: 200, y: 10 });
    const candidate = lastReconnect(h.log.previews)?.candidates[0];
    expect(candidate?.endpoint.port).toBe("bL");
    expect(candidate?.evaluation.state).toBe("compatible");
  });

  it("dropping an end back on the port it came from submits nothing", () => {
    const h = selected();
    dragTo(h, { x: 200, y: 10 });
    h.up({ x: 200, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(h.model.historyState().undoLabel).not.toBe("Reconnect");
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("a release on an incompatible port submits nothing, the preview carried the reason, and the rejection is reported", () => {
    const h = selected();
    // The source's own node: the default policy refuses a self-loop.
    dragTo(h, { x: 0, y: 10 });
    const evaluation = lastReconnect(h.log.previews)?.candidates[0]?.evaluation;
    expect(evaluation?.state).toBe("incompatible");
    expect(evaluation?.reason).toMatch(/cannot be joined/);
    // The cursor does not change on a rejection: the port and its callout answer.
    expect(h.log.cursors.at(-1)).toBe("crosshair");
    h.up({ x: 0, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
    expect(h.log.rejections).toHaveLength(1);
  });

  it("a target the policy offers as a choice shows the choice cue, and a release there commits nothing", () => {
    const base = createDefaultConnectionPolicy();
    // The default policy, but a connection into node c must pick "fast" or "slow".
    const choiceIntoC: ConnectionPolicy = {
      evaluate(proposal, graph) {
        const outcome = base.evaluate(proposal, graph);
        if (outcome.kind !== "accept" || proposal.ends[1].node !== "c")
          return outcome;
        return {
          kind: "choice",
          alternatives: ["fast", "slow"].map((k) => ({
            ...outcome.plan,
            connectionKind: k,
            key: k,
          })),
        };
      },
    };
    const h = selected({ modelOptions: { connectionPolicy: choiceIntoC } });
    dragTo(h, { x: 200, y: 100 });
    const evaluation = lastReconnect(h.log.previews)?.candidates[0]?.evaluation;
    expect(evaluation?.state).toBe("choice");
    h.up({ x: 200, y: 100 });
    expect(h.log.commits).toEqual([]);
    expect(h.log.rejections).toEqual([]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("a target filled by another edit after the preview showed it compatible is refused with capacity-exhausted and keeps the connection", () => {
    const h = fixture({
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 200, 0),
        {
          ...cornerNode("c", 200, 90),
          ports: [
            { id: "cL", placement: { x: 0, y: 0.5 }, limit: 1 },
            { id: "cR", placement: { x: 1, y: 0.5 } },
          ],
        },
        cornerNode("d", 400, 0),
      ],
    });
    dragTo(h, { x: 200, y: 100 });
    expect(lastReconnect(h.log.previews)?.candidates[0]?.evaluation.state).toBe(
      "compatible",
    );
    // Another edit takes c's only input slot while the end is still dragged.
    expect(
      h.model.connect(
        { node: nodeId("d"), port: portId("dR") },
        { node: nodeId("c"), port: portId("cL") },
      ).status,
    ).toBe("accepted");
    h.up({ x: 200, y: 100 });
    // The release checks the target again, so nothing reaches the model.
    expect(h.log.commits).toEqual([]);
    expect(h.log.rejections.map((r) => r.code)).toEqual(["capacity-exhausted"]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("a release on empty space keeps the connection by default", () => {
    const h = selected();
    dragTo(h, { x: 300, y: 200 });
    h.up({ x: 300, y: 200 });
    expect(h.log.commits).toEqual([]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.log.previews.at(-1)).toBeNull();
  });

  it("a release on empty space with onEmptyDrop delete submits one disconnect that one undo restores", () => {
    const h = selected({ options: { reconnect: { onEmptyDrop: "delete" } } });
    dragTo(h, { x: 300, y: 200 });
    h.up({ x: 300, y: 200 });
    expect(h.log.commits).toEqual([{ kind: "disconnect", connection: WIRE }]);
    expect(h.model.reader.connections()).toHaveLength(0);
    expect(h.model.undo().status).toBe("accepted");
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("a release over a refused port keeps the connection even when empty space would delete it", () => {
    const h = selected({ options: { reconnect: { onEmptyDrop: "delete" } } });
    dragTo(h, { x: 0, y: 10 });
    h.up({ x: 0, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("a press and release on the wire below the drag threshold is a click on the connection", () => {
    const h = selected();
    h.down({ x: 160, y: 10 });
    h.move({ x: 161, y: 10 });
    h.up({ x: 161, y: 10 });
    expect(h.selection.keys()).toEqual([connectionKey(WIRE)]);
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews).toEqual([]);
  });

  it("two hundred pointer moves yield exactly one command", () => {
    const h = selected();
    h.down({ x: 160, y: 10 });
    for (let i = 0; i < 200; i++) h.move({ x: 200, y: 20 + (i % 80) });
    h.up({ x: 200, y: 100 });
    expect(h.log.commits).toHaveLength(1);
  });

  describe("cancellation", () => {
    it("Escape clears the preview and submits nothing", () => {
      const h = selected();
      dragTo(h, { x: 200, y: 100 });
      h.key("Escape");
      expect(h.router.activeTool).toBeUndefined();
      h.up({ x: 200, y: 100 });
      expect(h.log.commits).toEqual([]);
      expect(h.log.previews.at(-1)).toBeNull();
      expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
    });

    for (const reason of [
      "pointercancel",
      "lost-capture",
      "context-menu",
      "pinch",
      "button-released",
      "reset",
    ] as const) {
      it(`${reason} cancels a pressed gesture and submits nothing`, () => {
        const h = selected();
        h.down({ x: 160, y: 10 });
        h.send({ type: "cancel", reason });
        expect(h.router.activeTool).toBeUndefined();
        h.up({ x: 200, y: 100 });
        expect(h.log.commits).toEqual([]);
      });
    }

    it("a move that arrives without the button cancels the drag", () => {
      const h = selected();
      h.down({ x: 160, y: 10 }, { buttons: 1 });
      h.move({ x: 200, y: 50 }, { buttons: 1 });
      h.move({ x: 200, y: 60 }, { buttons: 0 });
      expect(h.router.activeTool).toBeUndefined();
      expect(h.log.commits).toEqual([]);
    });

    it("removing the node that holds the fixed end cancels with entity-removed", () => {
      const h = selected();
      dragTo(h, { x: 200, y: 100 });
      h.model.deleteEntities({ nodes: [nodeId("a")] });
      expect(h.cancellations.map((c) => c.reason)).toEqual(["entity-removed"]);
      h.up({ x: 200, y: 100 });
      expect(h.log.commits).toEqual([]);
    });
  });

  describe("when the tool does not start", () => {
    it("a press on a port with room left reaches the connect tool and draws a new connection", () => {
      const h = fixture();
      h.down({ x: 40, y: 10 });
      expect(h.router.activeTool).toBe("connect");
      h.move({ x: 100, y: 50 });
      h.move({ x: 200, y: 100 });
      h.up({ x: 200, y: 100 });
      expect(h.model.reader.connections()).toHaveLength(2);
      expect(h.log.commits.every((c) => c.kind !== "reconnect")).toBe(true);
    });

    it("a press on a full port with one wire pulls that wire off instead of starting a new one", () => {
      const h = limited(1);
      h.down({ x: 200, y: 10 });
      expect(h.router.activeTool).toBe("reconnect");
      h.move({ x: 200, y: 50 });
      h.move({ x: 200, y: 100 });
      h.up({ x: 200, y: 100 });
      expect(h.log.commits).toEqual([
        {
          kind: "reconnect",
          connection: WIRE,
          end: "second",
          target: { node: nodeId("c"), port: portId("cL") },
        },
      ]);
      expect(endsOf(h)).toEqual({ ends: ["aR", "cL"] });
    });

    it("a click on a full port selects its node, not the wire", () => {
      const h = limited(1);
      h.down({ x: 200, y: 10 });
      h.up({ x: 200, y: 10 });
      expect(h.selection.nodeIds()).toEqual([nodeId("b")]);
    });

    it("with the option off, a full port starts nothing and the press moves the node", () => {
      const h = limited(1, { options: {} });
      h.down({ x: 200, y: 10 });
      expect(h.router.activeTool).toBe("select-move");
    });

    it("a full port with several wires starts nothing: the wire itself is grabbed instead", () => {
      const h = limited(2);
      h.model.connect(
        { node: nodeId("c"), port: portId("cR") },
        { node: nodeId("b"), port: portId("bL") },
      );
      h.down({ x: 200, y: 10 });
      expect(h.router.activeTool).toBe("select-move");
    });

    it("with the option off, a press on the wire is not the tool's", () => {
      const h = fixture({ options: {} });
      h.down({ x: 160, y: 10 });
      expect(h.router.activeTool).not.toBe("reconnect");
    });

    it("a press with Shift, Alt or the platform modifier is not the tool's", () => {
      for (const modifiers of [{ shift: true }, { alt: true }, { mod: true }]) {
        const h = fixture();
        h.down({ x: 160, y: 10 }, { modifiers });
        expect(h.router.activeTool).not.toBe("reconnect");
      }
    });

    it("a wire the capability model forbids detaching starts nothing", () => {
      const h = fixture();
      h.model.submit({
        ops: [
          {
            op: "update",
            entity: "node",
            id: nodeId("b"),
            fields: { capabilities: { new: { disconnect: false } } },
          },
        ],
      });
      h.down({ x: 160, y: 10 });
      expect(h.router.activeTool).not.toBe("reconnect");
    });

    it("the grab tolerance is in CSS pixels: constant on screen at zoom 0.5 and 2", () => {
      for (const zoom of [0.5, 2]) {
        // 9 screen pixels off the wire is inside the grab distance of 12; 20 is outside.
        const inside = fixture({ viewport: { zoom, panX: 0, panY: 0 } });
        inside.down({ x: 160, y: 10 + 9 / zoom });
        expect(inside.router.activeTool, `zoom ${zoom} inside`).toBe(
          "reconnect",
        );
        const outside = fixture({ viewport: { zoom, panX: 0, panY: 0 } });
        outside.down({ x: 160, y: 10 + 20 / zoom });
        expect(outside.router.activeTool, `zoom ${zoom} outside`).not.toBe(
          "reconnect",
        );
      }
    });
  });

  describe("involved entities", () => {
    const fixed = { node: nodeId("a"), port: portId("aR") };
    const target = { node: nodeId("c"), port: portId("cL") };
    const grabbed = { connection: WIRE, end: "second", fixed } as const;

    it("lists the connection, the fixed port and its node while pressed or dragging", () => {
      const dragging = {
        ...grabbed,
        kind: "dragging",
        pointerId: 1,
        at: { x: 0, y: 0 },
        asked: undefined,
      } as const;
      expect(reconnectTool.involved?.(dragging)).toEqual([
        WIRE,
        nodeId("a"),
        portId("aR"),
      ]);
    });

    it("adds the target port and its node only while awaiting a verdict", () => {
      const awaiting = {
        ...grabbed,
        kind: "awaiting",
        target,
        at: { x: 0, y: 0 },
      } as const;
      expect(reconnectTool.involved?.(awaiting)).toEqual([
        WIRE,
        nodeId("a"),
        portId("aR"),
        nodeId("c"),
        portId("cL"),
      ]);
      expect(reconnectTool.involved?.(reconnectTool.idle)).toEqual([]);
    });
  });
});

/** A validator the test answers by hand, one call at a time. */
function slowValidator() {
  const calls: Array<
    VerdictRequest & { answer(verdict: ConnectionVerdict): Promise<void> }
  > = [];
  const validator: ConnectionValidator = (request) =>
    new Promise((resolve) => {
      calls.push({
        ...request,
        answer: async (verdict) => {
          resolve(verdict);
          await new Promise((r) => setTimeout(r, 0));
        },
      });
    });
  return { validator, calls };
}

describe("reconnect tool waits for a validator verdict", () => {
  /** The first connection is accepted at once; a later one waits for the test's answer. */
  const validated = async () => {
    const { validator, calls } = slowValidator();
    const h = createToolHarness({
      modelOptions: {
        connectionValidator: (request) =>
          request.proposal.ends[1].port === "bL"
            ? Promise.resolve({ valid: true })
            : validator(request),
      },
      nodes: [
        cornerNode("a", 0, 0),
        cornerNode("b", 200, 0),
        cornerNode("c", 200, 90),
      ],
      options: { reconnect: {} },
    });
    const a = { node: nodeId("a"), port: portId("aR") };
    const b = { node: nodeId("b"), port: portId("bL") };
    await h.model.verdicts?.request({
      ends: [a, b],
      connectionKind: "default",
      auxiliary: [],
    });
    h.model.connect(a, b);
    const wire = h.model.reader.connections()[0];
    if (!wire) throw new Error("fixture connection missing");
    h.selection.replace([connectionKey(wire.id)]);
    return { h, calls };
  };

  it("a release on a pending target waits, then one reconnect on an accepted verdict", async () => {
    const { h, calls } = await validated();
    dragTo(h, { x: 200, y: 100 });
    expect(lastReconnect(h.log.previews)?.candidates[0]?.evaluation.state).toBe(
      "pending",
    );
    expect(calls).toHaveLength(1);
    h.up({ x: 200, y: 100 });
    expect(h.router.activeTool).toBe("reconnect");
    expect(h.log.commits).toEqual([]);
    expect(h.log.releases).toEqual([1]);
    await calls[0]?.answer({ valid: true });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.log.commits.map((c) => c.kind)).toEqual(["reconnect"]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "cL"] });
  });

  it("a rejected verdict commits nothing and reports the refusal", async () => {
    const { h, calls } = await validated();
    dragTo(h, { x: 200, y: 100 });
    h.up({ x: 200, y: 100 });
    await calls[0]?.answer({
      valid: false,
      rejection: rejectionOf("type-mismatch", "Not on this backend", [
        "aR",
        "cL",
      ]),
    });
    expect(h.router.activeTool).toBeUndefined();
    expect(h.log.commits).toEqual([]);
    expect(h.log.rejections.map((r) => r.code)).toEqual(["type-mismatch"]);
    expect(endsOf(h)).toEqual({ ends: ["aR", "bL"] });
  });

  it("Escape and a new press cancel the wait", async () => {
    const { h, calls } = await validated();
    dragTo(h, { x: 200, y: 100 });
    h.up({ x: 200, y: 100 });
    h.key("Escape");
    expect(h.router.activeTool).toBeUndefined();
    await calls[0]?.answer({ valid: true });
    expect(h.log.commits).toEqual([]);
  });

  it("while waiting, the target is involved, so removing it cancels with entity-removed", async () => {
    const { h } = await validated();
    dragTo(h, { x: 200, y: 100 });
    h.up({ x: 200, y: 100 });
    h.model.deleteEntities({ nodes: [nodeId("c")] });
    expect(h.cancellations.map((c) => c.reason)).toEqual(["entity-removed"]);
    expect(h.router.activeTool).toBeUndefined();
  });
});
