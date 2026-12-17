# Spec Delta

## ADDED Requirements

### Requirement: Snapping mode
The view SHALL have one snapping mode at a time, set by the tool option `snapMode` with the values `off` and `grid`; the default SHALL be `grid`. In `grid` mode, node moves, resize handles and the placement of an item dragged in from outside SHALL snap to the grid when a grid step is set and to nothing when it is not. In `off` mode none of them SHALL snap, whatever the grid step.

#### Scenario: Default mode keeps today's behaviour
- **WHEN** no snapping mode is given and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement snap to that grid, and with no grid step none of them snap

#### Scenario: Off mode stops every pointer snap
- **WHEN** the mode is `off` and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement follow the pointer exactly

### Requirement: Snapping mode changes
Changing the snapping mode at runtime SHALL apply from the next input event and SHALL NOT cancel a gesture in progress. The mode SHALL NOT change keyboard nudging, which keeps stepping by the grid step when one is set.

#### Scenario: Nudging ignores the mode
- **WHEN** the mode is `off`, a grid step of 20 is set and the user nudges the selected node with an arrow key
- **THEN** the node moves by the grid step, as in `grid` mode

#### Scenario: Switching during a drag
- **WHEN** the mode changes from `grid` to `off` while a node is being dragged
- **THEN** the next preview and the committed position follow the pointer exactly, and the gesture is not cancelled

## MODIFIED Requirements

### Requirement: Snapping the node's corner
In `grid` mode with a grid step set, a node move SHALL snap the top-left of the dragged node's displayed bounds, the body box after rotation and mirroring, to the grid, and the other moved nodes SHALL follow by the same offset. The suppression modifier SHALL turn snapping off, and with no grid step or in any other mode nothing SHALL snap to the grid.

#### Scenario: Corner on the grid
- **WHEN** a grid step of 20 is set and a node 60 wide and 40 high is dragged and released near (103, 58)
- **THEN** the top-left of its displayed bounds is at (100, 60)

#### Scenario: Rotation does not shift the grid
- **WHEN** a node 60 wide and 20 high is rotated by one quarter turn and dragged
- **THEN** the top-left of its displayed bounds, now 20 wide and 60 high, lands on a grid point

#### Scenario: Others follow the anchor
- **WHEN** three nodes are selected and dragged
- **THEN** only the dragged node's displayed top-left is snapped and the other two move by the same offset

#### Scenario: Suppression and no grid
- **WHEN** the suppression modifier is held, or no grid step is set
- **THEN** the move is not snapped
