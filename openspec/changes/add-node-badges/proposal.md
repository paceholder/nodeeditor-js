# Proposal

## Why

When a drag cannot move a selected node (the view is locked, a capability denies the move, the
node's group is pinned and locked), the move preview draws its own dashed warning outline and a
bare padlock in world space on the interaction layer. That drawing belongs to no painter, looks
different from every other state the view shows, and the padlock it draws is one of three
padlocks in the library: the group frame, the connect preview's "unavailable" glyph and the
move preview each draw their own.

## What Changes

- **One icon module.** The padlock and the pin move out of the group frame painter into one
  shared module of the render layer. The frame painter, the connect preview's "unavailable"
  glyph and the new node badge draw the padlock from it. `drawPadlock` and `drawPin` are
  exported from `view/advanced`, so a host legend or custom painter can draw the same icons.
- **"Cannot move" is a node state.** The view state the scene layer reads gains an optional
  `isBlocked(id)` query: the node is selected but the current drag cannot move it. The view
  feeds it from the move preview's list of nodes that stay in place. Node painters receive it as
  `state.blocked`. The scene layer repaints when that set changes (gesture start and end),
  never on a pointer move.
- **One badge row.** The scene layer draws a node's badges itself, after the painter, in the
  node's own space and at every detail level, so they turn with the node: round filled badges
  of constant on-screen size, in one row centred on the body's top-right corner. A blocked node
  shows a padlock badge for the duration of the gesture: a disc in the warning colour holding the
  group frame's padlock at the same on-screen size and line width, in the theme colour that
  contrasts most with the disc. Error and warning badges stay small plain dots.
- **The move preview draws ghosts and group frames only.** The dashed warning outline and the
  bare padlock are removed.

Requirements implemented: a new `canvas-view` requirement, "Node badges".

## Out of scope

- Badges a host adds itself (custom icons, counts, a badge registry).
- A padlock badge for nodes that are not part of a drag (a permanently locked node at rest).
- Changing how the move tool decides which nodes stay in place.

## Impact

- `view`: `ViewState` gains an optional `isBlocked`; `NodePaintInput.state` gains `blocked`.
- `view/advanced`: two new values, `drawPadlock` and `drawPin` (ceiling raised by two).
- Docs: the painter section of the view guide and the interaction table; changelog.
