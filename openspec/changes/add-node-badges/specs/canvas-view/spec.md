## ADDED Requirements

### Requirement: Node badges
The scene layer SHALL draw a node's badges after its painter, in the node's own space, at every detail level. Badges SHALL be round, filled, of constant on-screen size, in one row starting centred on the body's top-right corner. An error or warning status SHALL show that badge. A selected node the current drag cannot move SHALL show, during the gesture, a padlock badge holding the group frame's padlock at its on-screen size. Badges SHALL differ by shape and size.

#### Scenario: Blocked node shows a padlock badge during the drag
- **WHEN** the user drags a selection in which one node cannot be moved
- **THEN** that node stays in place and shows a padlock badge on its top-right corner until the drag ends, and no dashed outline is drawn around it

#### Scenario: Pointer moves do not repaint the scene
- **WHEN** the pointer moves during that drag
- **THEN** only the interaction layer is repainted; the scene layer repaints when the drag starts and when it ends

#### Scenario: One row with a constant size
- **WHEN** a node has a padlock badge and an error badge and the view is zoomed in or out
- **THEN** both badges lie on the body's top edge in one row starting at the top-right corner without overlapping, with the same sizes and gaps on screen at every zoom

#### Scenario: Same padlock as a group
- **WHEN** a blocked node and a locked group are painted at any zoom
- **THEN** the node's padlock and the group's padlock are the same icon with the same on-screen size and line width

#### Scenario: Badges turn with the node
- **WHEN** a blocked node is rotated
- **THEN** its badges sit on the rotated body's top-right corner

#### Scenario: Different by shape
- **WHEN** a padlock badge and a warning badge are drawn in the same colour
- **THEN** the padlock badge is a larger disc carrying the padlock icon and the warning badge is a small plain dot
