# Design

## Context

- `add-snapping-modes` (not yet merged) gives `snapMode`, the folder `src/view/interact/snapping/`
  and `snapMove(input): { offset }`, called by the select-move tool on every pointer move.
- The scene holds one `NodeEntry` per node with `anchors`: each has `portId`, a world `position`,
  a world outward unit `normal` and a capture radius. Node bounds are in the spatial index;
  `queryRect` returns node and connection items, and a node's entry gives its anchors. There is no
  port index, and none is needed.
- The theme's `portRadius` (default 4 CSS px at zoom 1) is the drawn port circle;
  `lodHidePortsBelow` is the zoom below which ports are not drawn and not pickable.
- A move preview is `{ kind: "move", offset, moving, locked, groups? }` on the interaction layer.
- Motivation, scope and what follows are in the proposal.

## Goals / Non-Goals

**Goals:** a pure, headless-testable finder; per-axis levelling by port direction; a both-axes
magnet; the two behaviours independent options with a fixed priority; cost bounded by the nodes
within reach; one place `add-hold-to-connect` reuses.

**Non-Goals:** the policy, connections, snapping to edges or centres, any new public name beyond
the two option types.

## Decisions

### D1. One finder, two radii, no policy
`findPortSnaps(input)` in `snapping/port-candidates.ts`. Input: the moved ports (world positions at
the current raw offset and their normals), a `targets` function returning the anchors of the nodes
inside a rectangle, a radius in world units, a mode (`level` or `coincide`), and the previous
choice. For `level` it returns, per axis, `{ delta, target } | undefined`; for `coincide` the one
nearest pair and the shift that makes the two positions equal. It reads no scene object, so unit
tests feed it arrays, and the select-move tool wires `targets` to the scene. It has no policy
parameter: `add-hold-to-connect` evaluates the pairs it finds. Results are identical for any
input order.

### D2. Which axis a port levels
The axis comes from the normal: `|n.x| > |n.y|` levels y (a horizontal wire leaves it), the
opposite levels x, and equal magnitudes or a zero normal level both. A fixed 45-degree tie is
deterministic and rare. Both ports of a level must use its axis, so a side port never levels
with the height of a top or bottom port. Rejected: levelling every port on both axes (guides for a left port against
another node's x are noise) and reading the port's declared side (a model without a side still has
a normal).

### D3. Distances in world units from screen and size
- Level tolerance = `portRadius * 2 / zoom` (about one port circle across, constant on screen).
- Reach = `alignmentReach` (a multiple, default 1) times the larger side of the moved nodes'
  combined bounds; the query rectangle is the moved bounds grown by the reach.
- Port snapping radius = `radiusPx / zoom`, default 12 CSS px; hysteresis = a third of it.
- Alignment hysteresis = half the tolerance. A kept level also gives way to a port under 0.7
  of its distance: without that, a guide held on to its first port however near another came.

### D4. The query is a rectangle on the node index
`scene.queryRect(grownBounds, "hit")` gives nodes; the tool drops the moved ones and reads
`anchors` of the rest. There is no hidden-port state in the model today, so none is filtered;
if one is added the filter belongs in `targets`. The cost is the number of nodes in the rectangle
times their ports. One rectangle serves both behaviours (the port snapping radius is smaller than
the reach). A radius query on ports would need a port index kept in step with the node index;
rejected.

### D5. The pipeline and its priority
`snapMove` computes the raw offset, then, in this order, the first that applies decides:
1. port snapping, when on and a coincident pair is within the radius: both axes;
2. alignment, when `snapMode` is `alignment`: per axis, each axis independently;
3. the grid, when `snapMode` is `grid`;
4. the raw offset.
Alt (the suppression flag already passed to `snapMove`) returns the raw offset. Below
`lodHidePortsBelow` steps 1 and 2 are skipped. The three stay independent: step 1 reads only the
`portSnapping` option, step 2 only the mode, so any combination is valid. Rejected: making port
snapping a zone of alignment (an app that wants the magnet without levelling needs it alone).
Hysteresis is kept per behaviour in the drag state.

### D6. Several coinciding pairs
The nearest pair decides the offset. After the offset is applied the finder lists every other
moved port that now lies within half a CSS pixel of a target port (the geometry of the two nodes
matches). These pairs are part of the preview and are the input of `add-hold-to-connect`; this
change only draws them. Nothing is assumed about which of them could be connected.

### D7. Result, preview and guides
`snapMove` returns `{ offset, guides, snaps }`. `guides` are `{ axis, from, to }` world segments,
at most one per axis, spanning the two aligned ports. `snaps` is the list of coinciding pairs
`{ moving, target, position }`. The move preview gains optional `guides` and `snaps` fields; one
painter file, `render/paint/previews/snap-marks.ts`, draws the guide lines and a ring at each
coinciding pair, after the ghosts. Colour: a new token `alignmentGuideColor` with the CSS name
`--nodeeditor-alignment-guide-color` (the rings use `selectionColor`, an existing token). Width is
one device pixel. Image export reads the scene layers only, so a preview never appears in it; a test
pins this.

### D8. Group and locked nodes
The moved ports are those of every moved (movable) node; the combined bounds give the reach. Locked
nodes are not in the moved set, so neither their ports nor their bounds count.

### D9. Routers (checked)
Two levelled ports whose normals do not face each other (right against right, top against left)
are levelled all the same, and coinciding ports touch whatever their normals. Read with
`snapped-ports.test.ts`, six pairs through the three routers:
- Every route is finite and `complete`, so nothing throws and no pair needs special care.
- Facing and levelled: the straight router draws a line, the Bezier router a cubic, and the
  orthogonal router a single segment (no vias). This is the picture alignment aims for.
- Same direction, levelled (right against right): the Bezier router draws a looped cubic and the
  orthogonal router a detour with four vias; the straight router a line through the nodes.
- Perpendicular, levelled: the orthogonal router draws a three-via route.
- Coinciding facing ports: the straight and orthogonal routers draw a path with no extent; the
  Bezier router draws a sliver about 11.5 units wide that doubles back along the line, because its
  handles follow the normals. So the collapsed wire of `add-hold-to-connect` must hide a wire by its
  end positions being equal, not by the path being short.
Decision: the finder does not filter by facing. Levelling stays geometric; the routes for ports
that do not face are the routers' business and look as they do today for any such connection.

### D10. Benchmark
A case on `bench/perf-page` moves a node over F-HUGE (20,000 nodes) and over F-TYPICAL (1,000),
reporting the nodes examined and the frame time; the claim of the spec is that both examine the same
number.

## Risks / Trade-offs

- Alignment with a far node at a reach of 2 can feel sticky in dense areas → nearest-wins, a
  small tolerance, a default reach of 1 and an option for live tuning.
- The magnet and the levelling both react near a port; the priority of D5 makes the result
  deterministic, but the guide lines vanish when the magnet takes over → the ring marks the pair.
- A port with a zero normal levels both axes, which can fight the per-axis levelling of another
  port in the same node → the nearest candidate wins per axis, as everywhere.

## Open Questions

- Default reach (1 or larger), snapping distance (12 px) and hysteresis after live use; the options
  exist for this.
