# Proposal

## Why

With `gridStep` set, a node move snaps the dragged node's centre to the grid. A node whose
width is an odd number of grid cells then has its edges on half cells, nodes of different sizes
do not line up, and a rotated non-square node lines up differently from the same node unrotated.
Schematic and card editors expect the node's corner on the grid, and other editors snap the
top-left corner too. Snapping the centre has no use that the corner does not cover better. A
host asked for this (host proposal P3b); resize already snaps a corner, so the two gestures
would then agree.

## What Changes

- **A node move snaps the top-left corner of the node's displayed bounds** (the body box after
  rotation and mirroring) to the grid, and moves the node's centre by the same offset. The
  centre snapping of today is removed; there is no option, because there is one behavior.
- Only the anchor node of the drag is snapped, as today; the other selected nodes and group
  frames follow by the same offset, so their relative positions stay.
- Only the corner is on the grid. When a node's size is not a multiple of the grid step, its
  right and bottom edges are off the grid; hosts that want them aligned size their nodes in
  grid steps.
- Alt still suppresses snapping. With no `gridStep`, nothing snaps.
- Not changed: the model, `position` (still the centre), commands, patches, snapshots, resize
  snapping, and keyboard nudging by grid steps.

Requirements implemented: a new requirement in `interaction` (snapping the node's corner).

## Impact

- `view`: no new public name. Existing hosts that set `gridStep` see nodes snap by their
  corner instead of their centre; the library is pre-release with no consumers.
- Docs: `docs/interaction.md` (move and tool options).
