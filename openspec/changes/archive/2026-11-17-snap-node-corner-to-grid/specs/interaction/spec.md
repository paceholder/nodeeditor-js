## ADDED Requirements

### Requirement: Snapping the node's corner
With a grid step set, a node move SHALL snap the top-left of the dragged node's displayed bounds, the body box after rotation and mirroring, to the grid, and the other moved nodes SHALL follow by the same offset. The suppression modifier SHALL turn snapping off, and with no grid step nothing SHALL snap.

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
