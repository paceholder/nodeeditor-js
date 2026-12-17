# Proposal

## Why

Engineering diagrams, a 1D system schematic for one, read best when connected components sit on a
common level: the output port of one and the input port of the next on the same line, so the wire
between them is straight, or touching so there is no wire at all. The grid cannot give that,
because ports sit at different offsets inside nodes of different sizes. The user needs a moved node to
line its ports up with, or press them against, the ports of nodes already placed, without a separate
align command. Some applications need one of these without the other: levelling with no magnet, or
the magnet with no levelling.

## What Changes

Two independent position behaviours for pointer moves of nodes. Neither touches the model: a
release only moves the node. Connecting is a separate change (`add-hold-to-connect`).

- **Alignment**, a value of `snapMode` (`off | grid | alignment`, one at a time): a moved port levels
  with another node's port. A port with a horizontal normal (left or right side) snaps the node's
  y, a port with a vertical normal snaps x, a port with no direction snaps both. Geometry only; it
  never asks the connection policy. Candidates come from the scene's spatial index with a radius
  query, with a reach of a multiple of the moved node's size (default 1, meant for 1 to 2) and a
  tolerance of about one port circle. Guides, thin lines through the aligned ports, are drawn in
  the preview layer with a theme colour.
- **Port snapping**, a separate option `portSnapping: PortSnappingOptions | false` (default
  `false`; an object turns it on): when a moved port comes within a small distance (default 12
  CSS px) of another node's port, the node snaps on both axes so the two ports coincide. It is
  geometric as well: every port is a target, whether or not the pair could be connected. It works
  with any `snapMode`, including `off`.
- **Priority, no exclusion.** Port snapping, where it captures, wins over alignment, which wins
  over the grid; outside the port snapping zone the mode applies as it did. The three can all be
  on at once; none requires another.
- **A shared candidate finder** under `src/view/interact/snapping/`, which `add-hold-to-connect`
  reuses, and `guides` and a port-snap marker added to the result of `snapMove`.
- **A benchmark entry** that shows the cost of a move does not depend on the number of nodes.

Requirements implemented: the alignment mode rule, the port levelling rule, the level candidate
choice rule, the alignment reach and targets rule, the alignment guides rule, the alignment in
group moves rule, the port snapping rule, the port snapping targets rule and the snapping
priority rule (all new).
Relies on, unchanged: the snapping mode rules of `add-snapping-modes`, the rule for group movement
with snapping, the level-of-detail rule that hides ports when zoomed out and the image export rule.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `interaction`: the alignment mode, port levelling, reach and targets, guides, port snapping,
  the priority between the three, and group moves.

## Out of Scope

- Connecting two ports, the hold before it, the policy and the hidden wire of coincident ends
  (`add-hold-to-connect`).
- Node edges and node centres as targets, alignment of a resize, keyboard nudges, and the ghost of
  an item dragged in from outside (it is not a node and has no ports).
- A filter by port type or by policy (an idea in the backlog; both behaviours stay geometric).
- Changing the suppression modifier: Alt suppresses alignment and port snapping as it suppresses
  the grid.

## Dependencies

- `add-snapping-modes` must land first: it adds the `snapMode` option and its rules, which this
  change extends, and the result object of `snapMove` that gains `guides`.
- Planned order: `add-snapping-modes`, this change, `add-hold-to-connect`.

## Impact

- New files under `src/view/interact/snapping/` (finder, level choice, port snap, guides), fields in
  the move preview, a painter for the guide and the port-snap marker, one theme token with its CSS
  name `--nodeeditor-alignment-guide-color`, the option `portSnapping`, `alignmentReach`, docs, a
  stress-page entry and the backlog.
- Public surface: the `view` entry is at its ceiling of exported names. `PortSnappingOptions` and
  `SnapMode` need room, which is an owner decision at apply time.
