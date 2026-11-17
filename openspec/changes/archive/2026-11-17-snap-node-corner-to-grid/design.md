# Design

## Context

- `dragOffset` (`src/view/interact/tools/move-offset.ts`) snaps `anchor.position + offset`, the
  centre of the pressed node, to `gridStep` and returns the offset all moved nodes share.
- The scene knows a node's displayed bounds: `scene.node(id).bodyBounds` is the body box in
  world space after the node's transform (rotation, mirroring). The move tool's context
  already has `scene.node`.

## Decisions

### D1. Corner only, no option

The host proposal asked for a choice between the centre and the box. Other editors (React
Flow, QtNodes, tldraw, Excalidraw, draw.io) all snap the top-left corner and none snaps the
centre. Snapping the centre has no use the corner does not cover, and the library is
pre-release with no consumers, so the centre behavior is replaced and no `snapTo` option
exists. Snapping the far edge too is not done: for a size that is not a multiple of the step it
would jump between two snap points on an uneven pattern.

### D2. Snap the anchor's top-left, shift the centre by the same offset

The tool reads the anchor node's displayed bounds `b` (at the drag start) and snaps
`b.x + raw.x` and `b.y + raw.y` to the grid. The returned offset is the difference to the
unsnapped position, as today, so the rest of the gesture (other nodes, groups, preview,
commit through `moveNodes`) is unchanged. The model still stores the centre.

### D3. The bounds are read at the press, not recomputed per move

The anchor's displayed bounds do not change during a move (a move does not rotate or resize),
so the tool takes `bodyBounds` once when the drag starts and keeps it in the anchor record.
If the node has no scene entry (a stale or invalid node), it falls back to the centre.

### D4. Only the move changes

Resize already snaps a corner. Keyboard nudging moves by whole grid steps and keeps whatever
alignment the node had. Dock snapping and paste placement are separate features and are
untouched. Snapping the size on resize is a separate idea.

## Risks

- A node that is not on the grid before the first drag stays off it for a pure nudge; the
  docs say that the corner is aligned by dragging.
- A custom geometry with a displayed box that differs from its body box would snap the body
  box. This is intended: the body box is the node's displayed bounds everywhere else.
