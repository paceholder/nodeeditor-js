# Design

## Context

- `paintNodes` in `src/view/render/paint/scene-layer.ts` draws the painter, then the
  selection outline and the diagnostic dots in node-local space; `overview-painter.ts` does the
  same after its batches. `ViewState` (`isSelected`, `isHovered`, `isHidden`, `isUnconfirmed`)
  is how view-local state reaches both.
- The select-move tool already splits a dragged selection into `moving` and `locked` and puts
  both in the `move` preview. The preview host (`preview-host.ts`) turns a preview into the
  scene layer's hidden set and repaints the scene only when that set changes.

## Decisions

### D1. The blocked set follows the hidden set's path

The preview host keeps a second ID set beside the hidden one, filled from `preview.locked` of
a `move` preview and empty otherwise. Setting a preview replaces both sets; the scene is
invalidated only when one of them changed, so a pointer move repaints the interaction layer
alone. The view's merged `ViewState` reads it as `isBlocked`, next to a host-supplied
`isBlocked` if any.

### D2. Badges are one list with one layout

The decoration pass builds a list: the padlock badge first when the node is blocked, then the
diagnostic badges in their order. A pure layout function places the discs on the body's top
edge, the first centred on the top-right corner and each next one further left so that a fixed
gap separates neighbouring discs whatever their radii. Radii and gap are in screen pixels. The
padlock goes first so it appears at the same place on every blocked node.

### D3. Shape, not only colour

Error and warning badges are small plain dots (radius 5 screen pixels). The padlock badge is a
larger disc in the warning colour holding the group frame's padlock at the same size and line
width: its box side is the scene's group frame metric `lockSizePx` (16 by default) and its stroke
1.5 CSS pixels, read from the same metrics the frame uses so the two cannot drift; the disc is
`lockSizePx + 6` pixels across. The owner found a padlock shrunk to dot size unreadable. The icon colour is whichever of the theme's background and text
colours contrasts more with the warning colour (dark on amber in both built-in schemes); an
unparsable colour falls back to the background.

### D4. One padlock

`drawPadlock(ctx, box, locked, lineWidth)` and `drawPin` move to
`src/view/render/primitives/icons.ts`. They draw in any space (the box is a plain rectangle).
The connect glyph keeps its size and draws a closed padlock in its colour.

## Risks

- Every badge gets a thin ring in the background colour so it reads apart from a selection
  outline of a similar colour.
