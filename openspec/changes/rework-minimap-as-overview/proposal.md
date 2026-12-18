# Proposal

## Why

The minimap we have shows the area the main view shows, scaled down, and takes no input. That adds nothing the main view does not already show: the person sees nothing of where the rest of the document lies and cannot jump to it. An application that shows large schematics asked for the kind other editors have: the whole document in a small picture, with a frame for the area the main view shows, and the frame can be dragged to move the main view. The first kind helps nobody who asked, so the minimap is reworked into this one instead of keeping both.

## What Changes

- **BREAKING:** the minimap shows the whole document instead of the main view's area. It shows every node and connection fitted into the box at the overview level, and a frame for the area the main view shows. The box keeps the main view's shape, so it does not change size when the document grows. The same-area picture is removed.
- The minimap takes pointer input, on the minimap only: dragging the frame pans the main view, and pressing anywhere else on the picture centres the main view on that place (smoothly) and continues as a drag of the frame. It never changes the model, the selection or the history.
- The fitted area always includes the frame, so the frame never leaves the box. While a drag is running the fit stays fixed, so the frame follows the pointer without the picture moving under it.
- Moving the frame inside the fitted area repaints no nodes: the frame is a DOM element, not part of the canvas picture. The nodes are repainted only when the scene or the fitted area changes.
- Two new theme tokens colour the frame (`minimapFrameFill`, `minimapFrameStroke`).
- Placement, inset, width, theme, hiding, the shared scene, the `minimap` option and handle and the React `minimap` prop stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities
- `minimap`: the picture is the whole document with a draggable frame instead of the main view's area; input is taken on the minimap; repainting follows the picture, not the viewport.

## Impact

- `src/view/view-minimap.ts`: the picture is the fitted document; the minimap tracks the fitted area and the frame.
- `src/view/platform/minimap-viewport.ts` (the same-area mapping) is replaced by the fit of the document and the frame; `dom/minimap-box.ts` gets the frame element and the pointer handling.
- `src/core/space/`: `bounds()` on the spatial index (the tree answers from its root) and `contentBounds()` on the scene, so the picture can read the document's bounds without a pass over every entry.
- Theme: two new tokens in the registry, the token list and the theming reference.
- Tests: the minimap tests of the same-area picture are rewritten; new pure fit tests, browser tests for the picture, the frame and the drag.
- Demo 12 and its text, the view guide, the react guide, the theming reference and the changelog (a breaking note).
- Out of scope: wheel zoom on the minimap; a resizable frame; showing selection or hover; a lower repaint rate for very large graphs (stays on the backlog); keyboard use of the minimap (the main view already pans and zooms from the keyboard); an option to turn the minimap's input off.
