/** Group frame painting, headless: a recording context over a real geometry scene. */
import { describe, expect, it } from "vitest";
import {
  createGeometryScene,
  type GroupId,
  groupLockBox,
  groupPinBox,
  type NodeId,
  nodeId,
  portId,
} from "../../../core/index.js";
import { DEFAULT_GROUP_FRAME_METRICS } from "../../../core/space/geometry/group-frame.js";
import {
  buildModel,
  twoPortNode,
} from "../../../core/space/scene/scene-fixtures.js";
import { fakeContext, testFrame } from "../../test-support.js";
import { createAssetService } from "../assets/asset-service.js";
import { createGroupFramePainter } from "../presets/group-frame-painter.js";
import type {
  GroupFramePainter,
  GroupFramePaintInput,
} from "../registries/painter-types.js";
import { createPainterRegistries } from "../registries/painters.js";
import { DEFAULT_THEME, mergeTheme } from "../theme/tokens.js";
import { paintGroupFrames } from "./group-layer.js";
import {
  DEFAULT_Z_ORDER,
  EMPTY_ITEM_STATE,
  type ItemState,
  paintScene,
} from "./scene-layer.js";

const a = nodeId("a");
const b = nodeId("b");

function setup(state: ItemState = EMPTY_ITEM_STATE) {
  const model = buildModel([
    twoPortNode("a", 0, 0),
    twoPortNode("b", 100, 40),
    twoPortNode("far", 5000, 5000),
  ]);
  const scene = createGeometryScene(model);
  const painters = createPainterRegistries();
  const faults: unknown[] = [];
  const deps = {
    reader: model.reader,
    scene,
    painters,
    zOrder: DEFAULT_Z_ORDER,
    state,
    assets: createAssetService(),
    fault: (e: unknown) => faults.push(e),
  };
  const group = (nodes: readonly NodeId[], style?: string): GroupId => {
    const made = model.groupNodes(nodes, style === undefined ? {} : { style });
    if (made.status !== "accepted") throw new Error("group failed");
    return made.changed.groups[0] as GroupId;
  };
  return { model, scene, painters, deps, faults, group };
}

/** A painter that records what it is given. */
function recorder() {
  const inputs: GroupFramePaintInput[] = [];
  const painter: GroupFramePainter = { paint: (_ctx, i) => inputs.push(i) };
  return { painter, inputs };
}

/** A recording context that can measure text, as the default painter needs. */
function measuringContext() {
  const fake = fakeContext();
  (fake.ctx as unknown as Record<string, unknown>).measureText = (
    text: string,
  ) => ({ width: text.length * 7 });
  return fake;
}

describe("group frame painter", () => {
  it("is its own registration: an app painter replaces the default and node painting is unchanged", () => {
    const { painters, deps, group } = setup();
    const id = group([a, b]);
    const { painter, inputs } = recorder();
    const nodePainter = painters.nodes.get("t");
    let notified = 0;
    painters.group.onChange(() => notified++);
    painters.group.set(painter);
    expect(notified).toBe(1);
    expect(painters.nodes.get("t")).toBe(nodePainter);
    const stats = paintScene(fakeContext().ctx, deps, testFrame());
    expect(inputs.map((i) => i.group.id)).toEqual([id]);
    expect(stats).toMatchObject({ nodes: 2, groups: 1 });
  });

  it("paints frames before connections and nodes, so they lie beneath them", () => {
    const { painters, deps, group } = setup();
    group([a, b]);
    const order: string[] = [];
    painters.group.set({ paint: () => order.push("group") });
    painters.nodes.replace("t", { paint: () => order.push("node") });
    paintScene(fakeContext().ctx, deps, testFrame());
    expect(order).toEqual(["group", "node", "node"]);
  });

  it("paints a painter's legend above the connections and beneath the nodes, so a wire leaving through the top edge runs under the title", () => {
    const { painters, deps, group, model } = setup();
    group([a, b]);
    const order: string[] = [];
    painters.group.set({
      paint: () => order.push("frame"),
      paintLegend: () => order.push("legend"),
    });
    painters.connections.replace("default", {
      paint: () => order.push("wire"),
    });
    painters.nodes.replace("t", { paint: () => order.push("node") });
    model.connect(
      { node: a, port: portId("aR") },
      { node: b, port: portId("bL") },
    );
    paintScene(fakeContext().ctx, deps, testFrame());
    expect(order).toEqual(["frame", "wire", "legend", "node", "node"]);
  });

  it("does not call the painter for a frame outside the visible area (culled painting)", () => {
    const { painters, deps, group } = setup();
    group([nodeId("far")]);
    const { painter, inputs } = recorder();
    painters.group.set(painter);
    const stats = paintScene(fakeContext().ctx, deps, testFrame());
    expect(inputs).toEqual([]);
    expect(stats.groups).toBe(0);
  });

  it("passes the frame, title strip, a lock box of constant screen size, and the states", () => {
    const selected = { ...EMPTY_ITEM_STATE, isSelected: () => true };
    const { painters, deps, scene, group } = setup(selected);
    const id = group([a, b]);
    const { painter, inputs } = recorder();
    painters.group.set(painter);
    for (const zoom of [0.5, 2]) {
      paintScene(
        fakeContext().ctx,
        deps,
        testFrame({ zoom, panX: 0, panY: 0 }),
      );
      const input = inputs.at(-1);
      expect(input?.frame).toEqual(scene.group(id)?.frame);
      expect(input?.titleStrip).toEqual(scene.group(id)?.titleStrip);
      expect((input?.lockBox.w ?? 0) * zoom).toBeCloseTo(16);
      expect(input?.state).toEqual({
        selected: true,
        hovered: false,
        joinTarget: false,
        unconfirmed: false,
        editing: false,
      });
    }
  });

  it("a style key selects a named style, and an unknown key falls back to the default without an error", () => {
    const { painters, deps, faults, group } = setup();
    group([a], "note");
    group([b], "missing");
    const { painter, inputs } = recorder();
    painters.group.set(painter);
    const theme = mergeTheme(DEFAULT_THEME, {
      groupStyles: { note: { groupFill: "yellow" } },
    });
    paintScene(
      fakeContext().ctx,
      deps,
      testFrame({ zoom: 1, panX: 400, panY: 300 }, theme),
    );
    expect(inputs.map((i) => i.style.groupFill)).toEqual([
      "yellow",
      DEFAULT_THEME.groupFill,
    ]);
    expect(inputs[0]?.style.groupStroke).toBe(DEFAULT_THEME.nodeStroke);
    expect(faults).toEqual([]);
  });

  it("a painter that throws is contained and reported, and the other frames and nodes still paint", () => {
    const { painters, deps, faults, group } = setup();
    group([a]);
    group([b]);
    let calls = 0;
    painters.group.set({
      paint() {
        calls++;
        if (calls === 1) throw new Error("boom");
      },
    });
    const fake = fakeContext();
    const stats = paintScene(
      fake.ctx,
      deps,
      testFrame({ zoom: 1, panX: 400, panY: 300 }),
    );
    expect(calls).toBe(2);
    expect(faults).toHaveLength(1);
    expect(stats.nodes).toBe(2);
    const saves = fake.calls.filter((c) => c === "save").length;
    expect(fake.calls.filter((c) => c === "restore").length).toBe(saves);
  });

  it("skips a frame the item state hides (a drag preview draws it instead)", () => {
    const { painters, deps, group } = setup();
    const id = group([a, b]);
    const { painter, inputs } = recorder();
    painters.group.set(painter);
    paintScene(
      fakeContext().ctx,
      { ...deps, state: { ...EMPTY_ITEM_STATE, isHidden: (x) => x === id } },
      testFrame(),
    );
    expect(inputs).toEqual([]);
  });
});

describe("default group frame painter: states differ by more than color", () => {
  const paintRecorded = (
    over: Partial<GroupFramePaintInput["state"]>,
    locked = false,
    zoom = 1,
  ) => {
    const { scene, group, model } = setup();
    const id = group([a, b]);
    if (locked) model.setGroupLocked(id, true);
    const entry = scene.group(id);
    if (!entry) throw new Error("no frame");
    const fake = measuringContext();
    const deps = {
      painter: createGroupFramePainter(),
      metrics: scene.groupMetrics,
      state: {
        isSelected: () => over.selected === true,
        isHovered: () => false,
        isEditing: () => over.editing === true,
      },
    };
    const frame = testFrame({ zoom, panX: 0, panY: 0 });
    const items = [{ ...entry, joinTarget: over.joinTarget === true }];
    // Both passes, as the scene layer runs them around the connections.
    paintGroupFrames(fake.ctx, deps, frame, items);
    paintGroupFrames(fake.ctx, deps, frame, items, "legend");
    return { fake, entry };
  };
  const paint = (
    over: Partial<GroupFramePaintInput["state"]>,
    locked = false,
    zoom = 1,
  ) => paintRecorded(over, locked, zoom).fake.calls;
  const count = (calls: string[], name: string) =>
    calls.filter((c) => c === name).length;

  it("an idle frame has a dashed border and a selected frame a solid, thicker one", () => {
    const idle = paint({});
    const selected = paint({ selected: true });
    // Idle sets a dash pattern and clears it; selected only clears.
    expect(count(idle, "setLineDash")).toBe(2);
    expect(count(selected, "setLineDash")).toBe(1);
    expect(idle).toContain("lineWidth=1");
    expect(selected).toContain(`lineWidth=${DEFAULT_THEME.selectionWidth}`);
  });

  it("a group about to gain a node gets a second, inner border", () => {
    const idle = paint({});
    const joining = paint({ joinTarget: true });
    expect(count(joining, "roundRect")).toBe(count(idle, "roundRect") + 1);
    expect(joining).toContain(`strokeStyle=${DEFAULT_THEME.selectionColor}`);
  });

  it("a locked group draws a closed, filled padlock and an unlocked one an open shackle", () => {
    const open = paint({}, false);
    const closed = paint({}, true);
    // The closed padlock fills its body; the open one adds the free end of the shackle.
    // Each padlock is drawn twice: its halo, then the icon.
    expect(count(closed, "fill")).toBe(count(open, "fill") + 2);
    expect(count(open, "lineTo")).toBe(count(closed, "lineTo") + 2);
  });

  it("draws the title, and at the overview level neither title nor padlock", () => {
    const full = paint({});
    expect(count(full, "fillText")).toBe(1);
    // The title's halo, then its text; the padlock's shackle with its halo.
    expect(count(full, "strokeText")).toBe(1);
    expect(count(full, "arc")).toBe(2);
    const overview = paint({}, false, DEFAULT_THEME.lodOverviewBelow / 2);
    expect(count(overview, "fillText")).toBe(0);
    expect(count(overview, "arc")).toBe(0);
    expect(count(overview, "roundRect")).toBe(1);
  });

  it("the pin and padlock hide with the port labels, and the border closes over their gap", () => {
    const shownZoom = DEFAULT_THEME.lodReducedBelow;
    const hiddenZoom = DEFAULT_THEME.lodReducedBelow * 0.9;
    // Ports and titles are still shown there: only the port labels decide.
    expect(hiddenZoom).toBeGreaterThan(DEFAULT_THEME.lodHidePortsBelow);
    const shown = paintRecorded({}, false, shownZoom).fake;
    const hidden = paintRecorded({}, false, hiddenZoom).fake;
    // The padlock's shackle is the only arc the default painter draws.
    expect(count(shown.calls, "arc")).toBe(2);
    expect(count(hidden.calls, "arc")).toBe(0);
    // The clip path: the outer rectangle and one gap per item on the edge.
    const clipRects = (f: typeof shown) =>
      f.methods
        .slice(
          0,
          f.methods.findIndex((m) => m.name === "clip"),
        )
        .filter((m) => m.name === "rect").length;
    expect(clipRects(shown)).toBe(3);
    expect(clipRects(hidden)).toBe(2);
    expect(count(hidden.calls, "fillText")).toBe(1);
  });

  it("the frame painter is told whether the icons are shown: not once the port labels or the ports are hidden, whichever comes first", () => {
    const { scene, group } = setup();
    const id = group([a, b]);
    const entry = scene.group(id);
    if (!entry) throw new Error("no frame");
    const { painter, inputs } = recorder();
    const deps = {
      painter,
      metrics: scene.groupMetrics,
      state: { isSelected: () => false, isHovered: () => false },
    };
    const iconsAt = (theme: typeof DEFAULT_THEME, zoom: number) => {
      const frame = testFrame({ zoom, panX: 0, panY: 0 }, theme);
      paintGroupFrames(fakeContext().ctx, deps, frame, [entry]);
      return inputs.at(-1)?.icons;
    };
    // Default theme: the port labels go first, at 0.6.
    expect(iconsAt(DEFAULT_THEME, 0.6)).toBe(true);
    expect(iconsAt(DEFAULT_THEME, 0.55)).toBe(false);
    // Ports hidden before the labels: the ports decide.
    const portsFirst = mergeTheme(DEFAULT_THEME, {
      lodReducedBelow: 0.3,
      lodHidePortsBelow: 0.5,
    });
    expect(iconsAt(portsFirst, 0.5)).toBe(true);
    expect(iconsAt(portsFirst, 0.45)).toBe(false);
  });

  it("a title being edited in place is left out, text and halo, while the frame and padlock stay", () => {
    const full = paint({});
    const editing = paint({ editing: true });
    expect(count(editing, "fillText")).toBe(0);
    expect(count(editing, "strokeText")).toBe(0);
    expect(count(editing, "arc")).toBe(count(full, "arc"));
    expect(count(editing, "roundRect")).toBe(count(full, "roundRect"));
  });

  it("title on the border: draws the title on the frame's top edge and strokes the border only outside the gaps for the title and the icons, in every state", () => {
    for (const state of [{}, { selected: true }, { joinTarget: true }]) {
      const { fake, entry } = paintRecorded(state);
      const { frame, titleStrip } = entry;
      const lockBox = groupLockBox(frame, DEFAULT_GROUP_FRAME_METRICS, 1);
      const pinBox = groupPinBox(frame, DEFAULT_GROUP_FRAME_METRICS, 1);
      const text = fake.methods.find((m) => m.name === "fillText");
      expect(text?.args[0]).toBe("Group");
      expect(text?.args[2]).toBe(frame.y);
      const clip = fake.methods.findIndex((m) => m.name === "clip");
      const stroke = fake.methods.findIndex((m) => m.name === "stroke");
      expect(fake.methods[clip]?.args).toEqual(["evenodd"]);
      expect(clip).toBeGreaterThan(-1);
      expect(clip).toBeLessThan(stroke);
      // The clip path: a big outer rectangle, then one gap per item on the top edge.
      const rects = fake.methods
        .slice(0, clip)
        .filter((m) => m.name === "rect")
        .slice(-3)
        .map((m) => m.args as number[]);
      const [, icons, title] = rects;
      const x = text?.args[1] as number;
      // The title's gap holds the measured text (7 px a letter here) with room either side.
      expect(title?.[0]).toBeLessThan(x);
      expect((title?.[0] ?? 0) + (title?.[2] ?? 0)).toBeGreaterThan(x + 5 * 7);
      expect(title?.[1]).toBe(titleStrip.y);
      // The icons' gap spans the pin and the padlock.
      expect(icons?.[0]).toBeLessThan(pinBox.x);
      expect((icons?.[0] ?? 0) + (icons?.[2] ?? 0)).toBeGreaterThan(
        lockBox.x + lockBox.w,
      );
    }
  });
});
