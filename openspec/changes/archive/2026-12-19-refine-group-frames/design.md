# Design

## Frame and title strip

`groupFrame` grows the union of the members' body bounds by `padding` on every side. `titleHeight` stays a metric but now sets the height of the title strip, a band centred on the frame's top edge: half of it lies outside the frame. The pin and lock boxes keep their constant screen size and are centred on the top edge too. Picking checks lock, pin and title before the border, as before, so the outer half of the strip still hits the title. The frame's painted bounds grow upward by half the strip so a frame whose title pokes above the visible area is still painted, and the scene's content bounds include it.

The frame is painted beneath the connections. Its title and icons are painted in a second, optional pass of the frame painter (`paintLegend`), which the scene layer runs right after the connections and before the nodes. The default painter draws them there over a halo of the background colour, so a wire leaving through the top edge passes under the title. An app's painter without the second pass draws everything in `paint`, as before.

The default painter clips the border with an even-odd clip that cuts two gaps out of the top edge: one behind the title text (its measured width plus a small margin) and one behind the pin and lock. The same clip serves the idle dashed border, the selected border and the doubled join border, so the states keep their shapes. The fill is not clipped.

## The escape segment from inside a body

The router used to start the clearance at the port. It now moves an end whose port lies inside the box it must clear (its body, or the frame it leaves) along the escape direction to the body's edge, routes from there exactly as before, and joins the port back on: when the first segment runs along the escape direction, the moved point is dropped and the port becomes the path's end; otherwise the moved point stays as a vertex. Ends on the body's edge are not moved, so ordinary routes are unchanged. End order independence holds because both ends are moved before they are put in canonical order.

## Who decides what

Each part has one job. The scene and the previews state a fact; the router owns the rule.

- A route end gets one more field, `frame`: the frame of the group the connection leaves at that end. It is absent when the end's node is in no group or both ends are in the same group. The body stays the node's body.
- The orthogonal router keeps that end clear of `frame` instead of the body, and takes the escape direction from the node as before. The rule lives in `orthogonal-exit.ts` (moving a port inside the box to its edge and joining it back on) and one line of the router. The straight and Bezier routers ignore the field, so nothing about groups reaches them.
- One core function, `exitFrame(group, otherGroup, frameOf)`, answers which frame an end leaves. The scene, the move preview and the connect preview call it, so the fact is computed in one place:

- the scene uses its own frames;
- the move preview computes frames from the moved nodes, so a dragged group's wires leave the frame where it is drawn;
- the connect preview treats a loose end as outside the group when the pointer is outside the frame.

## Frames and routes depend on each other one way each

A frame holds its members and the wires between them, so a wire inside the group never pokes out of it. A wire that leaves the group carries the frame. Wires inside a group carry no frame, so there is no cycle. The scene works in that order:
1. it routes wires inside a group or outside every group;
2. it builds the frames;
3. it routes the wires that leave a group.

The move preview does the same in `preview-groups.ts`: it routes the moved wires, builds the shown frames from bodies and inner wires, then routes again only the wires that leave a group.

When no orthogonal route can keep clear of the frame (the other end lies on it, as while a node is dragged out), the router routes as if there were no frame instead of returning a fallback that doubles back.

## Invalidation

`applyChange` sets groups before connections. A frame is rebuilt when a wire between two of its members is added, removed or rerouted. A connection is rerouted when one of its nodes changes geometry (as before), when a node changes group, and when a group it crosses changes: for every changed group the connections of its members whose other end is in another group or none. That is bounded by the members' connections, in line with bounded route invalidation.

During a move preview only the moved nodes' wires are ghosted, as before. A wire of a member that does not move follows the new frame when the move is committed.
