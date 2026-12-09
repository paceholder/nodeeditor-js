# Design

## Decisions

### D1. The interior is not a pick target
Picking, hover and the context menu stay as they are. The select-and-move tool itself looks
for a frame around a press that hit nothing, so nodes, ports and wires always win. With
overlapping frames the topmost one that is not pinned takes the press.

### D2. Leaving follows the modifier
A drop always lets a free node join; a member can leave only while the modifier is down. The tool router
passes presses and releases of Control and Meta to the active gesture, so the preview changes
without moving the pointer, and the auto-pan replay keeps the newest modifiers.

### D3. Pin
`GroupRecord.pinned`, optional in snapshots like `locked`. It is a protection against moving
by hand: dragging and the keyboard move leave a selected pinned group where it is, while
model commands from a host are not restricted. Members stay free, so the frame still follows
them. Pinned together with locked, no member moves by drag or keyboard.

### D4. Dragging a pinned frame
A drag on a pinned title strip or border pans from inside the select-and-move tool, since the
press has already selected the group. Its interior is plain canvas.

## Risks / Trade-offs

- A large unpinned group cannot be used to pan with the primary button; pinning it does.
- Touch devices have no modifier, so a member cannot be dragged out of a group there.
