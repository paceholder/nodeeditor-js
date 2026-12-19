# Proposal

## Why

A group frame reserves a title strip of 24 world units above its members on top of the 16 units of padding, and the strip is drawn as empty space. The top of a frame therefore reads as 40 against 16 on the other three sides, and the frame looks unbalanced. Filling the strip makes a group look like a node.

Orthogonal wires that leave a group also look wrong. A route turns 20 units after its port, so a wire from a bottom port runs along 4 units outside the frame's border and reads as part of the frame, and when it has to turn back toward a port above it, its next leg climbs through the frame's padding.

## What Changes

- The frame grows its members by the padding on all four sides; the title strip no longer adds to it. The title strip becomes a band centred on the frame's top edge. The title is drawn on the border line, in a gap of the border, like the legend of a fieldset, and the pin and padlock sit on the same line at the right, in their own gap.
- An orthogonal route's escape segment runs from the port until it leaves the end's body and then for the clearance. A port on the edge of its body, the common case, routes as before.
- For a connection whose two ends are not in the same group, the end inside a group carries the group's frame, and the orthogonal router keeps the wire clear of it as of a body. The wire leaves the frame along the port's escape direction, its first bend lies outside the frame, and the rest of the route stays clear of the frame. This is the default behaviour, with no setting: the scene fills a new `frame` field of the route end with data, and only the orthogonal router reads it.
- The scene computes group frames before routes and reroutes the connections that cross a group's border when the frame changes or a node joins or leaves.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `groups`: the frame's geometry (padding on all sides, a title strip centred on the top edge).
- `canvas-view`: the default frame painter draws the title and icons on the border line.
- `routing`: the escape segment leaves the body before the clearance counts; a wire leaving a group routes clear of the frame.

## Requirements

Refined: "Group frame derived from members", "Group title is shown and editable" (groups); "Group frame painter" (canvas-view); "Port escape and clearance" (routing). Added: "A wire that leaves a group stays out of its frame" (routing).

## Impact

- `src/core/space/geometry/group-frame.ts`: frame, title strip, lock and pin boxes.
- `src/core/space/routing/orthogonal-router.ts`: the escape segment from inside a body.
- `src/core/space/scene/`: the body a route end uses, frames before routes, rerouting of wires that cross a changed frame.
- `src/view/render/presets/group-frame-painter.ts`, the connect and move previews.
- Tests, the groups demo, the view guide and the changelog.
- Out of scope: obstacle-aware routing (other nodes and other groups are still not avoided); rerouting, during a move preview, of wires of members that do not move (they follow on release); nested groups (groups are flat).
