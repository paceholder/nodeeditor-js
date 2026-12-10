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
diagnostic badges in their order. A pure layout function places badge `i` on the body's top
edge, the first centred on the top-right corner and each next one further left, by a fixed
step; radius and step are in screen pixels (multiplied by `unit`). The padlock goes first so it
appears at the same place on every blocked node.

### D3. Shape, not only colour

Error and warning badges are plain filled dots. The padlock badge is a dot in the warning colour
with the padlock drawn inside. The icon colour is whichever of the theme's background and text
colours contrasts more with the warning colour (dark on amber in both built-in schemes); an
unparsable colour falls back to the background.

### D4. One padlock

`drawPadlock(ctx, box, locked, lineWidth)` and `drawPin` move to
`src/view/render/primitives/icons.ts`. They draw in any space (the box is a plain rectangle).
The connect glyph keeps its size and draws a closed padlock in its colour.

## Risks

- The diagnostic dots grow slightly (radius 5 to 6 screen pixels) so the padlock fits inside
  a badge of the same size. Probes that look for the error colour near the corner still find it.
