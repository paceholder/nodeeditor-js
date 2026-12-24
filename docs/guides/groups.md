# Guide: groups

Audience: application developers who frame nodes in groups.

This page answers how to put nodes into a [group](../glossary.md#group), what a group can
do, and how the view shows it and lets the user change it. A group is a visual frame around
some nodes, with a title, a lock and a pin. It organizes a graph for the person reading it
and changes nothing about ports, connections or what the graph means. The page covers the
model side first (it works without a browser), then what the mounted view adds.

## 1. Where a group lives

This section answers which part of the library keeps groups, and what that means for
undo, saving and several clients.

Groups live in the [model](../glossary.md#model), not in the [view](../glossary.md#view).
A group is a fourth kind of record beside nodes, ports and connections:

```
GroupRecord   id, title, locked, pinned, style?
NodeRecord    ..., group?          // the group this node belongs to
```

- **Membership is a field of the node.** A node is in one group or in none, by
  construction. `reader.groupMembers(id)` lists the members in node insertion order.
- **A group stores no rectangle.** Its frame is derived from its members
  ([section 3](#3-the-frame)).
- **A group is never empty.** The edit that takes the last member away removes the group
  in the same patch, and the model rejects a patch that would leave an empty group or a
  node naming a missing group.

Because groups are records, every group edit is a [patch](../glossary.md#patch): it can be
undone, it is checked like any other edit, it is saved with the graph, and every view of
the model shows the same groups. Group IDs come from the model's ID generator, like every
other ID. What belongs to each view instead is the selection, the hover, the computed frames
and the looks. With a [synced model](../glossary.md#synced-model), a group edit reaches the
[backend](../glossary.md#backend) like a node move does, and other clients receive it in
their next [sync](../glossary.md#sync). Why groups are stored this way is explained on the
[architecture page](../concepts/architecture.md#groups).

## 2. Commands

This section answers which model commands create and change groups.

```ts
const made = model.groupNodes([a, b, c], { title: "Inlet stage" });
const group = made.status === "accepted" ? made.changed.groups[0] : undefined;

model.addToGroup(group, [d]);
model.removeFromGroup([b]);
model.renameGroup(group, "Feed");
model.setGroupLocked(group, true);
model.setGroupPinned(group, true);
model.ungroup([group]);          // the nodes stay where they are
```

| Command | What it does |
| --- | --- |
| `groupNodes` | Puts the nodes into one new group. Nodes taken from other groups move into it; a group left without members is removed. The title defaults to `Group`. |
| `ungroup` | Removes the groups; members keep their positions and connections. |
| `addToGroup`, `removeFromGroup` | Explicit membership changes. Removing the last member removes the group. |
| `renameGroup` | Sets the title (at most 200 characters, else `out-of-range`). |
| `setGroupLocked` | Locks or unlocks. |
| `setGroupPinned` | Pins or unpins. |
| `moveNodes` with `membership` | A move that also changes membership, as one edit. This is what a drag commits. |
| `deleteEntities` with `groups` | Removes the listed groups and frees their surviving members. Deleting every member of a group removes the group too. |

Moving a group is a `moveNodes` over its members; there is no separate command.

**The lock.** A locked group moves only as a whole and its membership is frozen: a move of
some but not all members, and any change that makes a node join or leave, is rejected with
the code `group-locked`. Renaming, unlocking, ungrouping and deleting nodes still work.
The lock is part of the record, so it is undoable, saved, and the same for every client.

**The pin.** A pinned group is not moved by hand: it works as a backdrop. Dragging it
scrolls the view, the keyboard move leaves a selected pinned group where it is, and its
members stay free, so the frame still follows them. Pinned and locked together, no member
moves by drag or keyboard. The pin does not restrict commands a program submits. It is
independent of the lock, part of the record, and saved as `pinned`.

Membership changes only through these commands and through the drop of a drag
([section 4](#4-in-the-view)). Moving a node with the arrow keys into a frame, pasting, undo
or a sync never change which group a node belongs to on their own.

## 3. The frame

This section answers where a group's frame comes from and which parts of it can be hit.

The frame is the smallest rectangle around the members' bodies and the wires between them,
grown by the same padding on every side (default 16 world units). The title strip is a band centred on the frame's
top edge (default 20 high), so the title, the pin and the padlock sit on the border line,
like the legend of a form's field group, and the top padding is no larger than the others.
It follows the members
when one is moved, resized, rotated, added or removed. Frames are computed by the geometry
scene, which a view builds for itself; the model stores none of this.

```ts
const scene = createGeometryScene(model, { groupFrame: { padding: 24 } });
scene.group(id)?.frame;        // Rect in world units
scene.group(id)?.titleStrip;
scene.groups(visibleRect);     // frames meeting a rectangle, in document order
```

A wire from a member to a node outside the group routes with the frame as that end's
body: an orthogonal wire runs out of the frame along the port's direction, turns only
outside it and stays clear of it after that. A wire between two members of one group routes
as if there were no group, and the frame grows to hold it. When a wire cannot keep clear
of the frame (its other end lies on the frame), it routes as if there were no frame. There is no option for this; the scene reroutes such wires when
the frame changes or a node joins or leaves.

Picking reports four parts of a frame, after every node, port and connection at the same
point: `lock` (the padlock) and `pin` (left of it), both squares of constant size on
screen, `title` (the strip) and `border`. The interior is not a hit for picking, hover or
the context menu; the select-and-move tool itself treats a plain press there as a press on
the group.

## 4. In the view

This section answers what the user can do with groups in a mounted view. The full list of
gestures is on the [interaction page](../reference/interaction.md).

| Gesture or key | What happens |
| --- | --- |
| Click the title strip or the border | Selects the group (not its members). Shift and Ctrl/Cmd work as for nodes. |
| Click the blank interior | Selects the group. |
| Drag the title strip, the border or the blank interior | Moves every member, one undo step. |
| Shift or Ctrl/Cmd+drag on the blank interior | Starts a marquee. |
| Drag a node | Moves it; it keeps its membership and the frame follows. |
| Drop a node on a frame | The node joins that group. |
| Drag a member out holding Ctrl/Cmd | The member leaves its group when it is dropped clear of the frame. |
| Click the padlock | Locks or unlocks. |
| Click the pin | Pins or unpins. |
| Drag a pinned group | Scrolls the view. Its blank interior behaves as empty canvas. |
| Drag a member of a locked group | Moves the whole group. |
| Double-click the title, or F2 | Edits the title in place, in a field as wide as the text. Enter or clicking away commits, Escape cancels. |
| Ctrl/Cmd+G | Groups the selected nodes, selects the new group and opens its title editor. |
| Ctrl/Cmd+Shift+G | Ungroups the selected groups and the groups of the selected nodes. |
| Delete with a group selected | Removes the frame only. Select the nodes too to delete them. |
| Copy, cut, duplicate with a group selected | The group travels with all its members and gets a new ID on paste. Cut removes the members as well. |

**Joining and leaving by drag.** A free node joins the group whose frame holds its centre
when it is dropped (the one under the pointer when there are several). A member leaves only
while you hold Ctrl (Cmd on Apple systems) during the drag: it leaves when its centre is
outside its group's frame, and may join another group in the same drop. Without the key a
member dragged far stays in its group and the frame stretches to follow it. Press the key
after the drag has started, since at the press it adds to the selection. Both are judged
against the frames as they were when the drag began. A frame about to gain a node is drawn
with a doubled border, and pressing or releasing the key updates a leaving member at once.
A group whose members are all being dragged keeps them all, and a locked group takes and
releases nobody. The move and the membership change are one undo step. Turn it off with
`groups: { dragMembership: false }`. A touch device has no such key, so a member cannot be
dragged out there.

```ts
mountView(container, {
  model,
  interaction: {
    groups: { dragMembership: true, titleEditor: true }, // the defaults
    // groups: false  leaves frames painted but not interactive
  },
});
```

**Your own title editor.** With `titleEditor: false` the double-click and F2 raise an
event instead of opening the built-in field:

```ts
view.on("group-title-edit", ({ group, title, rect }) => {
  // rect is the title strip in client pixels; open your editor there, then:
  view.commands.run("group.rename", { title: edited });
});
```

**Commands.** `group.create` (`{ title?, style? }`), `group.ungroup`, `group.rename`
(`{ title? }`; without a title it opens the editor) are in the command registry, so a
toolbar or a context menu runs the same code as the shortcuts. The context-menu event
reports a `group` target for a right-click on a title strip or border, and the selection
lists `groups` beside `nodes` and `connections`.

## 5. Painting and styles

This section answers how a frame is drawn and how to change its look. The look belongs to
the view: two views of one model can draw the same groups differently. Only a group's
`style` key is stored in the graph.

The frame painter is its own registration, separate from node, port and connection
painters:

```ts
painters.group.set({
  paint(ctx, { group, frame, titleStrip, lockBox, pinBox, style, state, detail, icons, unit }) {
    // world space; draw the frame, the title, the lock and the pin as you like
    // (the pin and the lock only when `icons` is true)
  },
  // Optional: drawn above the connections and beneath the nodes. The default draws the
  // title and icons here, so a wire leaving through the top edge passes under the title.
  paintLegend(ctx, input) {},
});
```

The default (`createGroupFramePainter()`) draws a filled rounded rectangle, the title, a
pin (upright and filled when pinned, tilted and hollow when not) and a padlock. The title
and the two icons sit on the top edge, each in a gap of the border, and are drawn above
the wires over a halo of the background colour. Its states
differ by more than color: the border is dashed when idle, solid and thicker when selected, and doubled while a node is about to join; the padlock is
drawn closed or open. Frames are painted beneath connections and nodes, and at the
overview level of detail without the title.

The pin and the padlock keep their size on screen while the frame and its title shrink with
the zoom. They hide with the port labels, below the theme's `lodReducedBelow` (default 0.6),
or with the ports (`lodHidePortsBelow`) when those go first. The painter then gets
`icons: false`: the default draws neither and closes the border over their gap, and a press
there lands on the title strip instead of toggling the pin or the lock. A custom frame painter, or a legend of
your own, can draw the same icons with `drawPadlock(ctx, box, locked, lineWidth)` and
`drawPin(ctx, box, pinned, lineWidth)` from `@paceholder/nodeeditor-js/view/advanced`; they
fill and stroke with the context's current colors.

Colors come from the theme: `groupFill`, `groupStroke`, `groupTitleColor`, `groupRadius`,
`groupJoinColor`. A group's `style` key selects a named style; an unknown key uses the default.

```ts
view.setTheme({
  groupStyles: { note: { groupFill: "rgba(255, 214, 102, 0.12)", groupStroke: "#ffd666" } },
});
model.groupNodes([a, b], { title: "To review", style: "note" });
```

## 6. Saving, and synced models

This section answers how groups are saved, and what a backend has to do to keep them.

A saved [snapshot](../glossary.md#snapshot) lists groups in `groups`, and each member node
names its group in `group` (see [the format page](../reference/format.md#groups)). Both are
omitted when there are no groups, so a graph without groups is saved without either field.

With a [synced model](../glossary.md#synced-model) (`createSyncedModel`), a group edit
reaches the app's `onSubmit` as an ordinary submitted patch, with group operations and node
updates of the `group` field. The [backend](../glossary.md#backend) must store the group
records and each node's `group`, and the app code must include them in the graph it passes
to `syncGraph`; otherwise the groups disappear with the next sync. A backend that does not
want groups refuses those edits, and the model rolls them back. `decodeIntents` reports group
operations under the `other` intent. When the backend names new nodes, the create-fragment
intent of a paste lists the copied groups by key and each node's group key, and the
duplicate intent lists the IDs of the copied groups (see the
[synced-model guide](synced-model.md)).

Previous: [React](react.md) | Next: [Synced models](synced-model.md)
