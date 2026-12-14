# Tasks

## 1. Dash pattern for connections

- [x] 1.1 Add the `connectionDash` style token in world units with an empty default, merged and overridden like the connection width
- [x] 1.2 Ignore a pattern that is not a list of finite, non-negative numbers
- [x] 1.3 Use the resolved pattern in the connection painter; keep the preview and error dashes as they are
- [x] 1.4 Tests: the default draws dashed in world units, an empty pattern or an invalid one draws solid, a kind override dashes one kind, an empty override turns the default off, the painter option wins
- [x] 1.5 Update the theme reference and the CHANGELOG

## 2. Fit on first content

- [x] 2.1 Keep the pending initial fit while the model is empty and fit once when the first nodes arrive from any change origin
- [x] 2.2 Cancel the pending fit when the user pans or zooms first, and when an initial viewport was given
- [x] 2.3 Tests: document synced after mount, user moved first, second sync does not fit again
- [x] 2.4 Update the view guide and the react guide where `initialFit` is described

## 3. Drop target

- [x] 3.1 Add the drop target state machine: inactive, active at a position, with a pure transition function and headless tests
- [x] 3.2 Add `view.dropTarget` with `update`, `release` and `cancel`, and the `"drop"` event in the view event map
- [x] 3.3 Snap the ghost's top-left with the grid step and report the node's centre and top-left corner
- [x] 3.4 Report the early refusal from the lock and from the model's create permission, using `nodeType` when the item gives one
- [x] 3.5 Paint the ghost in the interaction layer, also in the refused state: the item's icon in its tint through the asset service, and the title below
- [x] 3.6 Clean up on dispose and on lock
- [x] 3.7 Browser tests: ghost follows the pointer, snapping with and without a grid, refusal, release raises one event, cancel and dispose leave nothing behind
- [x] 3.8 Export the new types from the `view` entry point and update the entry-point test
- [x] 3.9 Write the guide recipe: dragging from an app's tree, answering the drop event with the create command, delegated creation

## 4. Close

- [x] 4.1 Update `openspec/backlog.md` and archive the change
