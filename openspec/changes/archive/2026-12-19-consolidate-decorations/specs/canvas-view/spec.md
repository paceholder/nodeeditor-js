# Spec Delta

## ADDED Requirements

### Requirement: Padlock inside the title area
A selected node the current drag cannot move SHALL show, during the gesture, the group frame's padlock icon at its on-screen size and line width, without a disc, inside the body's top-right corner, so it covers no other node. It SHALL turn with the node and SHALL be drawn at every detail level.

#### Scenario: Blocked node shows a padlock during the drag
- **WHEN** the user drags a selection in which one node cannot be moved
- **THEN** that node stays in place and shows a padlock inside its top-right corner until the drag ends, and no dashed outline is drawn around it

#### Scenario: Pointer moves do not repaint the scene
- **WHEN** the pointer moves during that drag
- **THEN** only the interaction layer is repainted; the scene layer repaints when the drag starts and when it ends

#### Scenario: Same padlock as a group
- **WHEN** a blocked node and a locked group are painted at any zoom
- **THEN** the node's padlock and the group's padlock are the same icon with the same on-screen size and line width

#### Scenario: Padlock turns with the node
- **WHEN** a blocked node is rotated
- **THEN** its padlock sits inside the rotated body's corner

### Requirement: No dots at connection ends
The preset connection painter SHALL draw only the connection's line. Ports show whether they are connected, so no dot SHALL be drawn at a connection's ends.

#### Scenario: Plain line
- **WHEN** a connection is drawn with the preset painter
- **THEN** nothing is drawn at its ends beyond the line itself

## REMOVED Requirements

### Requirement: Node badges
**Reason**: A disc on a corner read as an unclear mark and stuck half outside the body. A node's status is now shown by the status border of the decorations capability, and the padlock by its own requirement inside the title area.
**Migration**: An app that wants a disc adds it as its own decoration through the view's decoration policy.
