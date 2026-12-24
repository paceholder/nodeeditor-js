import { describe, expect, it } from "vitest";
import { type GroupId, type NodeId, nodeId } from "../../../core/index.js";
import {
  cornerNode,
  cornerOf,
  createToolHarness,
  type ToolHarness,
} from "../../test-support/tool-harness.js";
import { groupKey, nodeKey } from "../selection/selection-model.js";
import type { InteractionOptionsInput } from "./interaction-options.js";

const N = (id: string): NodeId => nodeId(id);

function group(h: ToolHarness, ids: readonly string[], locked = false) {
  const made = h.model.groupNodes(ids.map(N));
  if (made.status !== "accepted") throw new Error("group failed");
  const id = made.changed.groups[0] as GroupId;
  if (locked) h.model.setGroupLocked(id, true);
  return id;
}

const members = (h: ToolHarness, id: GroupId) =>
  h.model.reader.groupMembers(id).map((n) => n.id);

/**
 * a and b side by side in one group; c and d free. Nodes are 40 x 20 with their top-left
 * corner at the given point, so the group's frame spans x -16..156 and y -16..36, with
 * the title strip a band from y -26 to -6 on its top edge, the lock icon around (140, -16)
 * and the pin around (120, -16).
 */
function setup(
  options: InteractionOptionsInput = {},
  locked = false,
  hidePortsBelow?: number,
) {
  const h = createToolHarness({
    ...(hidePortsBelow === undefined ? {} : { hidePortsBelow }),
    nodes: [
      cornerNode("a", 0, 0),
      cornerNode("b", 100, 0),
      cornerNode("c", 300, 0),
      cornerNode("d", 300, 200),
    ],
    options,
  });
  const id = group(h, ["a", "b"], locked);
  return { h, id };
}

const TITLE = { x: 70, y: -20 };
const LOCK = { x: 140, y: -16 };
const BLANK_INSIDE = { x: 70, y: 10 };

/** Press at `from`, drag to `to` in two steps and release. */
function drag(
  h: ToolHarness,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  h.down(from);
  h.move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 });
  h.move(to);
  h.up(to);
}

describe("group selection and movement", () => {
  it("a click on the title strip selects the group and not its members", () => {
    const { h, id } = setup();
    h.down(TITLE);
    h.up(TITLE);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
    expect(h.log.commits).toEqual([]);
  });

  it("a click on the border selects the group; Shift adds it to selected nodes", () => {
    const { h, id } = setup();
    h.selection.replace([nodeKey(N("c"))]);
    h.down({ x: 70, y: 36 }, { modifiers: { shift: true } });
    h.up({ x: 70, y: 36 }, { modifiers: { shift: true } });
    expect(h.selection.keys()).toEqual([nodeKey(N("c")), groupKey(id)]);
  });

  it("a press on a node inside the frame picks the node, not the group", () => {
    const { h } = setup();
    h.down({ x: 20, y: 10 });
    h.up({ x: 20, y: 10 });
    expect(h.selection.keys()).toEqual([nodeKey(N("a"))]);
  });

  it("dragging the frame by its title strip moves all members by the same offset in one command, and one undo moves them back", () => {
    const { h } = setup();
    drag(h, TITLE, { x: TITLE.x + 40, y: TITLE.y });
    expect(h.log.commits).toHaveLength(1);
    expect(h.log.commits[0]).toMatchObject({ kind: "moveNodes" });
    expect(cornerOf(h, "a")).toEqual({ x: 40, y: 0 });
    expect(cornerOf(h, "b")).toEqual({ x: 140, y: 0 });
    expect(cornerOf(h, "c")).toEqual({ x: 300, y: 0 });
    h.model.undo();
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
    expect(cornerOf(h, "b")).toEqual({ x: 100, y: 0 });
  });

  it("a drag from a blank spot inside the frame moves the group like a node, and pans nothing", () => {
    const { h, id } = setup();
    drag(h, BLANK_INSIDE, { x: BLANK_INSIDE.x + 50, y: BLANK_INSIDE.y });
    expect(h.log.commits).toHaveLength(1);
    expect(cornerOf(h, "a")).toEqual({ x: 50, y: 0 });
    expect(cornerOf(h, "b")).toEqual({ x: 150, y: 0 });
    expect(h.viewport().panX).toBe(0);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
  });

  it("a click on a blank spot inside the frame selects the group", () => {
    const { h, id } = setup();
    h.down(BLANK_INSIDE);
    h.up(BLANK_INSIDE);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
    expect(h.log.commits).toEqual([]);
  });

  it("Shift or the primary modifier inside the frame starts a marquee, not a move", () => {
    for (const modifiers of [{ shift: true }, { mod: true }]) {
      const { h } = setup();
      h.down(BLANK_INSIDE, { modifiers });
      expect(h.router.activeTool).toBe("marquee");
      h.move({ x: 130, y: 30 }, { modifiers });
      h.up({ x: 130, y: 30 }, { modifiers });
      expect(h.log.commits).toEqual([]);
    }
  });

  it("a marquee that covers the whole frame selects the group with its nodes", () => {
    const { h, id } = setup();
    h.down({ x: -30, y: -60 }, { modifiers: { shift: true } });
    h.move({ x: 200, y: 60 }, { modifiers: { shift: true } });
    h.up({ x: 200, y: 60 }, { modifiers: { shift: true } });
    expect(h.selection.keys()).toEqual([
      nodeKey(N("a")),
      nodeKey(N("b")),
      groupKey(id),
    ]);
  });

  it("with group interaction turned off a press on a title strip is a press on empty canvas", () => {
    const { h } = setup({ groups: false });
    drag(h, TITLE, { x: TITLE.x + 30, y: TITLE.y });
    expect(h.selection.size).toBe(0);
    expect(h.log.commits).toEqual([]);
    expect(h.viewport().panX).toBeGreaterThan(0);
  });

  it("the selection drops a group that is removed", () => {
    const { h, id } = setup();
    h.selection.replace([groupKey(id)]);
    h.model.ungroup([id]);
    expect(h.selection.size).toBe(0);
  });
});

describe("group lock", () => {
  it("dragging one member of a locked group moves every member by the same offset in one command", () => {
    const { h } = setup({}, true);
    drag(h, { x: 20, y: 10 }, { x: 60, y: 10 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.log.submits[0]?.status).toBe("accepted");
    expect(cornerOf(h, "a")).toEqual({ x: 40, y: 0 });
    expect(cornerOf(h, "b")).toEqual({ x: 140, y: 0 });
  });

  it("a free node dropped on a locked group moves and does not join", () => {
    const { h, id } = setup({}, true);
    drag(h, { x: 320, y: 10 }, { x: 120, y: 10 });
    expect(cornerOf(h, "c")).toEqual({ x: 100, y: 0 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
  });

  it("a locked group whose member may not move stays in place as a whole", () => {
    const { h } = setup({}, true);
    h.model.submit({
      ops: [
        {
          op: "update",
          entity: "node",
          id: N("b"),
          fields: { capabilities: { new: { move: false } } },
        },
      ],
    });
    drag(h, { x: 20, y: 10 }, { x: 60, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
    const preview = h.log.previews.find((p) => p?.kind === "move");
    expect(preview).toMatchObject({ moving: [] });
    expect(
      [...(preview?.kind === "move" ? preview.locked : [])].sort(),
    ).toEqual([N("a"), N("b")]);
  });

  it("a click on the padlock locks the group as one undoable edit", () => {
    const { h, id } = setup();
    h.down(LOCK);
    h.up(LOCK);
    expect(h.log.commits).toEqual([
      { kind: "setGroupLocked", group: id, locked: true },
    ]);
    expect(h.model.reader.getGroup(id)?.locked).toBe(true);
    expect(h.selection.size).toBe(0);
    h.model.undo();
    expect(h.model.reader.getGroup(id)?.locked).toBe(false);
    h.down(LOCK);
    h.up(LOCK);
    h.down(LOCK);
    h.up(LOCK);
    expect(h.model.reader.getGroup(id)?.locked).toBe(false);
  });

  it("a press on the padlock that is dragged away toggles nothing", () => {
    const { h, id } = setup();
    h.down(LOCK);
    h.move({ x: LOCK.x + 30, y: LOCK.y });
    h.up({ x: LOCK.x + 30, y: LOCK.y });
    expect(h.log.commits).toEqual([]);
    expect(h.model.reader.getGroup(id)?.locked).toBe(false);
  });

  it("with the ports hidden, the padlock is hidden too and a click there selects the group instead of locking it", () => {
    // The harness runs at zoom 1, so a threshold above it hides ports and group icons.
    const { h, id } = setup({}, false, 1.5);
    h.down(LOCK);
    h.up(LOCK);
    expect(h.log.commits).toEqual([]);
    expect(h.model.reader.getGroup(id)?.locked).toBe(false);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
  });

  it("a double-click on the frame does not toggle the lock", () => {
    const { h, id } = setup();
    for (const at of [TITLE, { x: 70, y: 36 }]) {
      h.down(at);
      h.up(at);
      h.down(at);
      h.up(at);
    }
    expect(h.model.reader.getGroup(id)?.locked).toBe(false);
    expect(h.log.commits).toEqual([]);
  });
});

describe("group pin", () => {
  const PIN = { x: 120, y: -16 };
  const pinnedSetup = (locked = false) => {
    const made = setup({}, locked);
    made.h.model.setGroupPinned(made.id, true);
    return made;
  };

  it("a click on the pin icon toggles the pin as one undoable edit", () => {
    const { h, id } = setup();
    h.down(PIN);
    h.up(PIN);
    expect(h.model.reader.getGroup(id)?.pinned).toBe(true);
    h.model.undo();
    expect(h.model.reader.getGroup(id)?.pinned).toBe(false);
  });

  it("a drag on a pinned title strip pans, moves nothing and leaves the group selected", () => {
    const { h, id } = pinnedSetup();
    drag(h, TITLE, { x: TITLE.x + 50, y: TITLE.y });
    expect(h.log.commits).toEqual([]);
    expect(h.viewport().panX).toBeGreaterThan(0);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
    expect(h.router.activeTool).toBeUndefined();
  });

  it("the interior of a pinned group is plain canvas: a drag pans and a click clears the selection", () => {
    const { h } = pinnedSetup();
    drag(h, BLANK_INSIDE, { x: BLANK_INSIDE.x + 50, y: BLANK_INSIDE.y });
    expect(h.log.commits).toEqual([]);
    expect(h.viewport().panX).toBeGreaterThan(0);
    h.selection.replace([nodeKey(N("c"))]);
    // The view has scrolled, but the pointer helpers take world points.
    h.down(BLANK_INSIDE);
    h.up(BLANK_INSIDE);
    expect(h.selection.size).toBe(0);
  });

  it("members of a pinned, unlocked group stay free and the frame follows them", () => {
    const { h, id } = pinnedSetup();
    drag(h, { x: 120, y: 10 }, { x: 130, y: 10 });
    expect(cornerOf(h, "b")).toEqual({ x: 110, y: 0 });
    expect(h.scene.group(id)?.frame.w).toBe(182);
  });

  it("a selected pinned group stays where it is when something else in the selection is dragged", () => {
    const { h, id } = pinnedSetup();
    h.selection.replace([groupKey(id), nodeKey(N("c"))]);
    drag(h, { x: 320, y: 10 }, { x: 340, y: 10 });
    expect(cornerOf(h, "c")).toEqual({ x: 320, y: 0 });
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
  });

  it("pinned and locked, a drag of a member moves nothing", () => {
    const { h } = pinnedSetup(true);
    drag(h, { x: 120, y: 10 }, { x: 160, y: 10 });
    expect(h.log.commits).toEqual([]);
    expect(cornerOf(h, "a")).toEqual({ x: 0, y: 0 });
    expect(cornerOf(h, "b")).toEqual({ x: 100, y: 0 });
  });
});

describe("group title is shown and editable: the pointer part", () => {
  it("a double-click on the title strip asks for the title editor; a single click only selects", () => {
    const { h, id } = setup();
    h.down(TITLE);
    h.up(TITLE);
    expect(h.log.titleEdits).toEqual([]);
    h.down(TITLE);
    h.up(TITLE);
    expect(h.log.titleEdits).toEqual([id]);
    expect(h.selection.keys()).toEqual([groupKey(id)]);
  });

  it("two presses far apart on the strip are two clicks, not a double-click", () => {
    const { h } = setup();
    h.down(TITLE);
    h.up(TITLE);
    h.down({ x: TITLE.x - 40, y: TITLE.y });
    h.up({ x: TITLE.x - 40, y: TITLE.y });
    expect(h.log.titleEdits).toEqual([]);
  });
});

const HELD = { modifiers: { mod: true } };

/** As `drag`, pressing the primary modifier after the drag has begun. */
function modDrag(
  h: ToolHarness,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  h.down(from);
  h.move({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }, HELD);
  h.move(to, HELD);
  h.up(to, HELD);
}

describe("drop to join, and drag out with the modifier to leave", () => {
  it("a plain drag never makes a member leave: the frame follows a member dragged far", () => {
    const { h, id } = setup();
    drag(h, { x: 120, y: 10 }, { x: 520, y: 310 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(h.log.commits[0]).not.toHaveProperty("membership");
    expect(h.scene.group(id)?.frame.w).toBe(572);
  });

  it("pressing the modifier without moving shows the member leaving, and releasing it takes that back", () => {
    const { h, id } = setup();
    h.down({ x: 120, y: 10 });
    h.move({ x: 300, y: 200 });
    h.move({ x: 520, y: 310 });
    const shown = () => h.log.previews.at(-1);
    expect(shown()).toMatchObject({
      groups: [{ group: id, members: [N("a"), N("b")] }],
    });
    h.key("Control", "key-down", { shift: false, alt: false, mod: true });
    expect(shown()).toMatchObject({
      groups: [{ group: id, members: [N("a")] }],
    });
    h.key("Control", "key-up");
    expect(shown()).toMatchObject({
      groups: [{ group: id, members: [N("a"), N("b")] }],
    });
    expect(h.log.commits).toEqual([]);
  });

  it("the modifier as it is at the release decides whether a member leaves, even without a key event", () => {
    const { h, id } = setup();
    h.down({ x: 120, y: 10 });
    h.move({ x: 520, y: 310 });
    h.up({ x: 520, y: 310 }, HELD);
    expect(members(h, id)).toEqual([N("a")]);
  });

  it("with the modifier, a member whose centre stays inside the frame is kept although its body reaches outside", () => {
    const { h, id } = setup();
    modDrag(h, { x: 120, y: 10 }, { x: 150, y: 10 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
  });

  it("a free node dropped with its centre on a group's frame joins it, and one undo returns it to its place outside the group", () => {
    const { h, id } = setup();
    drag(h, { x: 320, y: 10 }, { x: 120, y: 30 });
    expect(h.log.commits).toHaveLength(1);
    expect(h.log.commits[0]).toMatchObject({
      kind: "moveNodes",
      membership: [{ node: N("c"), group: id }],
    });
    expect(members(h, id)).toEqual([N("a"), N("b"), N("c")]);
    const frame = h.scene.group(id)?.frame;
    expect(frame && frame.y + frame.h).toBe(56);
    h.model.undo();
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(cornerOf(h, "c")).toEqual({ x: 300, y: 0 });
    expect(h.model.reader.getNode(N("c"))?.group).toBeUndefined();
  });

  it("while a free node is dragged over a frame the preview shows the frame around it, marked as joining, and the document is unchanged", () => {
    const { h, id } = setup();
    h.down({ x: 320, y: 10 });
    h.move({ x: 200, y: 10 });
    h.move({ x: 120, y: 30 });
    expect(h.log.previews.at(-1)).toMatchObject({
      kind: "move",
      groups: [{ group: id, members: [N("a"), N("b"), N("c")], joining: true }],
    });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(h.log.commits).toEqual([]);
  });

  it("a member dropped clear of its group's frame leaves, and one undo restores position and membership", () => {
    const { h, id } = setup();
    modDrag(h, { x: 120, y: 10 }, { x: 520, y: 310 });
    expect(members(h, id)).toEqual([N("a")]);
    expect(h.model.reader.getNode(N("b"))?.group).toBeUndefined();
    expect(h.scene.group(id)?.frame.w).toBe(72);
    h.model.undo();
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(cornerOf(h, "b")).toEqual({ x: 100, y: 0 });
  });

  it("a member can leave one group and join another in the same drop", () => {
    const { h, id } = setup();
    const other = group(h, ["d"]);
    // d's frame spans x 284..356 and y 160..236.
    modDrag(h, { x: 120, y: 10 }, { x: 320, y: 200 });
    expect(members(h, id)).toEqual([N("a")]);
    expect(members(h, other)).toEqual([N("b"), N("d")]);
    expect(h.log.commits).toHaveLength(1);
  });

  it("a node whose centre is inside two frames joins the one under the pointer, else the first in document order", () => {
    const build = () => {
      const h = createToolHarness({
        nodes: [
          cornerNode("a", 0, 0),
          cornerNode("b", 60, 0),
          cornerNode("c", 300, 0),
        ],
      });
      // Frames: first x -16..56, second x 44..116; both y -16..36, title strips y -26..-6.
      return { h, first: group(h, ["a"]), second: group(h, ["b"]) };
    };
    const centre = build();
    // Grabbed below its centre and dropped with the pointer below both frames.
    drag(centre.h, { x: 320, y: 18 }, { x: 50, y: 42 });
    expect(members(centre.h, centre.first)).toEqual([N("a"), N("c")]);
    const corner = build();
    // Grabbed right of its centre and dropped with the pointer inside the second frame.
    drag(corner.h, { x: 325, y: 3 }, { x: 60, y: 27 });
    expect(members(corner.h, corner.second)).toEqual([N("b"), N("c")]);
    expect(members(corner.h, corner.first)).toEqual([N("a")]);
  });

  it("when every member moves, nobody leaves the group", () => {
    const { h, id } = setup();
    modDrag(h, TITLE, { x: TITLE.x + 900, y: TITLE.y + 900 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(h.log.commits[0]).not.toHaveProperty("membership");
  });

  it("Escape during the drag returns the node and changes no membership", () => {
    const { h, id } = setup();
    h.down({ x: 320, y: 10 });
    h.move({ x: 200, y: 10 }, HELD);
    h.move({ x: 120, y: 30 }, HELD);
    h.send({ type: "cancel", reason: "escape" });
    h.up({ x: 120, y: 30 }, HELD);
    expect(h.log.commits).toEqual([]);
    expect(h.log.previews.at(-1)).toBeNull();
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    expect(cornerOf(h, "c")).toEqual({ x: 300, y: 0 });
  });

  it("with drag membership off the node moves and the group's membership is unchanged, while frames still follow their members", () => {
    const { h, id } = setup({ groups: { dragMembership: false } });
    modDrag(h, { x: 320, y: 10 }, { x: 120, y: 30 });
    expect(cornerOf(h, "c")).toEqual({ x: 100, y: 20 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    modDrag(h, { x: 120, y: 10 }, { x: 520, y: 310 });
    expect(members(h, id)).toEqual([N("a"), N("b")]);
    const shown = h.log.previews.filter((p) => p !== null).at(-1);
    expect(shown).toMatchObject({
      groups: [{ group: id, joining: false }],
    });
  });

  it("two hundred pointer moves over a frame still commit exactly one command", () => {
    const { h, id } = setup();
    h.down({ x: 320, y: 10 });
    for (let i = 1; i <= 200; i++) h.move({ x: 320 - i, y: 10 + i / 10 }, HELD);
    h.up({ x: 120, y: 30 }, HELD);
    expect(h.log.commits).toHaveLength(1);
    expect(members(h, id)).toEqual([N("a"), N("b"), N("c")]);
    expect(h.model.historyState().undoLabel).toBe("Move");
  });
});
