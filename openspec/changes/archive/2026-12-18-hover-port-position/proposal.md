# Proposal

## Why

The `hover` event carries a node's rectangle on screen, so an app can place a popover at a node
without a second query. A port's event has only the node and port IDs. An app that shows a pin's
description at the pin has to look the port up and project it itself.

## What Changes

- The `hover` event carries a `rect` for a port target too: the bounding square of the port's
  capture circle, in client pixels. Its half-side is the port's capture radius, which is
  in CSS pixels, so the square keeps its size at every zoom. A popover library can use it as a
  virtual reference element, as it does the node's rectangle.
- The rectangle exists while the view is measurable, as the node's does. Nothing else changes: when
  the event fires, what it names and the level-of-detail rule that hides ports are as before.

- `view.portRect(node, port)` answers the same rectangle at any time, so a popover can follow a
  pan or zoom, or open for a port that is not hovered.

## Capabilities

### Modified Capabilities

- `interaction`: the hover event carries the screen rectangle of a hovered port.
- `canvas-view`: the view reports a port's screen rectangle.

## Impact

`src/view/interact/hover/hover-types.ts`, `hover-tracker.ts`, `src/view/view-editing.ts`,
`src/view/mount-view.ts`, `docs/guides/view.md`, `CHANGELOG.md`.
