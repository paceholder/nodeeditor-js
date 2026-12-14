# drop-target Specification

## Purpose

The view lets an app drag content in from outside the canvas, such as a component from its own library tree. The app owns the drag source; the view owns the preview, the snapping and the drop report.

## Requirements

### Requirement: Drop target for content dragged in from outside
The view SHALL offer a drop target with three calls: `update` with the pointer's client position and an item while content is dragged over the view, `release` when the content is dropped and `cancel` when the drag ends without a drop. The item SHALL carry an app payload that the view never reads, and a size in world units; it MAY carry a title, an icon reference with a tint, and the node type that a drop would create. Each `update` SHALL return whether a drop at that position would be accepted, the position the content would take and, when it would not be accepted, the rejection that says why. The drop target SHALL never change the model, history or a snapshot by itself.

#### Scenario: Ghost follows the pointer
- **WHEN** the app calls `update` with a position over the view and an item of size 120 by 60
- **THEN** the view draws a ghost of that size at the position, and the next `update` moves it

#### Scenario: Ghost shows the icon and the title
- **WHEN** the item has an icon reference, a tint and a title
- **THEN** the ghost draws that icon in the tint inside the item's size, with the title below it

#### Scenario: Pointer outside the view
- **WHEN** the app calls `update` with a position outside the view
- **THEN** no ghost is drawn and the result says the position is outside the view

#### Scenario: Drag ends elsewhere
- **WHEN** the app calls `cancel` after some updates
- **THEN** the ghost disappears and no drop event is raised

### Requirement: The ghost snaps like a node move
With a grid step set, the ghost's top-left corner SHALL snap to the grid the way a moved node's top-left corner does, and the position reported for the drop SHALL be the node's centre in world units, the same position the create command takes, together with the top-left corner of the snapped bounds. The suppression modifier does not apply, because the drag is the app's; with no grid step nothing SHALL snap.

#### Scenario: Corner on the grid
- **WHEN** a grid step of 20 is set and an item 60 wide and 40 high is dragged near world (103, 58)
- **THEN** the ghost's top-left is at (100, 60), the reported top-left is (100, 60) and the reported centre is (130, 80)

#### Scenario: No grid
- **WHEN** no grid step is set
- **THEN** the ghost and the reported position follow the pointer exactly

### Requirement: Early refusal of a drop
`update` SHALL report a rejection, and the ghost SHALL be drawn in the refused state, when the view is locked, when the model cannot be edited, or when the model's permissions do not allow creating the item's node type; a check by node type happens only when the item names one. A refused drop SHALL raise no drop event on `release`.

#### Scenario: Creation not allowed
- **WHEN** the model forbids creating nodes and the app calls `update` over the view
- **THEN** the result carries the same rejection code that the create command reports, and the ghost shows the refused state

#### Scenario: Locked view
- **WHEN** the view is locked
- **THEN** `update` reports the view-locked rejection and `release` raises no drop event

### Requirement: One drop event carries the payload and the position
`release` over the view with an accepted position SHALL raise exactly one `"drop"` view event carrying the item's payload unchanged and the world position of the node's centre and of its top-left corner, and SHALL clear the ghost. The app SHALL create the node with the ordinary create command, so permissions, delegated creation, placeholders and history behave as for any other creation.

#### Scenario: Drop creates through the ordinary command
- **WHEN** the app drops an item and answers the drop event with a create command at the reported position
- **THEN** exactly one node is created, in one history entry, or delegated to the backend when creation is delegated

#### Scenario: Release outside the view
- **WHEN** the app calls `release` while the last position was outside the view
- **THEN** no drop event is raised and the ghost is cleared

### Requirement: The drop target cleans up with the view
Disposing the view or locking it while a drag is active SHALL clear the ghost and end the drop target's active state, and later calls SHALL do nothing and raise no event.

#### Scenario: Dispose during a drag
- **WHEN** the view is disposed between an update and a release
- **THEN** the ghost is gone and the release raises nothing
