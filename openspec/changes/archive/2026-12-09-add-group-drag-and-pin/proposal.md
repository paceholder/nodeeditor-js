# Proposal

## Why

A node is moved by dragging it, but a group only by its title strip or border: a drag inside
a frame pans the canvas. Leaving a group depends on pulling a node clear of the whole frame,
which feels like a hidden threshold. And a group cannot be kept still while it serves as a
backdrop.

## What Changes

- A drag on a frame's empty interior moves the group, and a click there selects it. Nodes,
  ports and wires inside still win; Shift or the primary modifier still starts a marquee.
- A free node dropped on a frame joins it. A member leaves only while the primary modifier
  (Cmd on Apple systems, Ctrl elsewhere) is held during the drag. "Outside" is the node's
  centre outside the frame as it was when the drag began.
- A pin, stored in the document, with an icon beside the padlock. A pinned group cannot be
  moved by dragging it; a drag on it pans. Pin and lock are independent.

## Impact

- Document: groups gain `pinned`. New command `setGroupPinned`.
- Behaviour: a plain drag-out no longer leaves; a drag inside a frame no longer pans.

## Out of Scope

- Any change to what the lock does: members move together and nobody joins or leaves.
- A stored frame rectangle or resizing a frame by hand: the frame follows its members.
- Menu commands to add or remove nodes: a node taken out by a menu stays where it was, usually
  still inside the frame, so it would look as if nothing happened.
