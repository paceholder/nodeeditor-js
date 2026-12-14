# Proposal

## Why

An app that replaces another node editor needs to let users drag a component from its own
library tree onto the canvas. The app owns the drag source, but the view must show where the
component will land, snap it like a moved node, and refuse early when creation is not allowed.
Today the app can only convert the pointer position and create the node with no preview, so it
is waiting for the library. Two smaller gaps from the same integration are bundled: the theme
cannot draw connections dashed, and an initial fit does nothing useful for a document
that arrives after the view is mounted.

## What Changes

- **Drop target on the view.** `view.dropTarget` takes the pointer position of content dragged
  from outside the view: `update(clientX, clientY, item)` while it is over the view,
  `release()` on drop and `cancel()` when the drag ends elsewhere. While it is active the view
  draws a ghost of the item (its icon, tinted, and its title) at the position it would take,
  snapped like a node move. `release()` raises one `"drop"` view event with the app's payload and
  the node position; the app creates
  the node with the ordinary create command, so permissions, the backend's answer, placeholders
  and history work as for any other creation.
- **Early refusal.** `update` tells the app whether a drop here would be accepted and, when not,
  why: the view is locked, creation is not allowed, or the pointer is outside the view.
- **Dash for connections.** A theme token for the dash pattern of connections, in world units so
  that it scales with the zoom. The app sets it for all connections and can switch it off with
  an empty pattern; it can also be set per connection kind or per connection, like the colour.
- **Fit on first content.** An initial fit that finds the model empty waits and fits once when
  the first content arrives, unless the user has already moved the viewport.
- Backlog: add this change at the top and record the idea of collapsed connections. Joining
  ports after a node is dragged next to another one is already the open docking change.

No **BREAKING** change. All additions are opt-in or only apply to inputs that did nothing useful
before.

## Capabilities

### New Capabilities

- `drop-target`: the view's handling of content dragged in from outside: the ghost, the
  position, early refusal and the drop event.

### Modified Capabilities

- `canvas-view`: the theme gains a dash pattern for connections; the initial fit waits for the
  first content when the model is empty.

## Impact

- `src/view`: a drop-target module on the interaction layer, a ghost painter that draws the item's icon and title, the `"drop"`
  event in the view event map, `ViewHandle.dropTarget`, an `initialFit` that waits.
- `src/view/render/theme`: one new token and its use in the connection painter.
- `src/react`: the handle already exposes the view, so no change expected.
- Docs: the view guide and the theme reference; a short recipe for dragging from an app's tree.
- Tests: headless transition tests and browser tests for the ghost, snapping, refusal and fit.
