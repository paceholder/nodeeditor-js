# Spec Delta

## ADDED Requirements

### Requirement: Alignment mode
The tool option `snapMode` SHALL accept `alignment` besides `off` and `grid`. In `alignment` mode a pointer move of nodes SHALL level the moved node's ports with other nodes' ports as the rules below say, and SHALL NOT snap to the grid, whatever `gridStep` is. The suppression modifier SHALL turn alignment off for that gesture. Resizing, keyboard nudging and an item dragged in from outside SHALL NOT align.

#### Scenario: Alignment replaces the grid
- **WHEN** the mode is `alignment`, a grid step of 20 is set and a node is dragged with no port near
- **THEN** the node follows the pointer exactly

#### Scenario: Suppression
- **WHEN** the mode is `alignment` and the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly and no guide is shown

#### Scenario: Other gestures do not align
- **WHEN** the mode is `alignment` and a node is resized, nudged with an arrow key, or an item is dragged in from outside
- **THEN** none of them aligns to a port

### Requirement: Port levelling
While a node is moved in `alignment` mode, a moved port SHALL level with another node's port only on an axis both ports use: y for a horizontal outward normal, x for a vertical one, both for no direction. It SHALL level only within the level tolerance of the target's coordinate, about one port circle in screen pixels at the current zoom. Levelling SHALL NOT consult the connection policy.

#### Scenario: Horizontal ports share y
- **WHEN** a node's right-hand output port is dragged to within the tolerance of the y of another node's left-hand input port
- **THEN** the moved node's y is set so the two ports have the same y, and its x follows the pointer

#### Scenario: Vertical ports share x
- **WHEN** a node's bottom port is dragged to within the tolerance of the x of another node's top port
- **THEN** the moved node's x is set so the two ports have the same x, and its y follows the pointer

#### Scenario: A side port ignores a top port
- **WHEN** a node's right-hand port is dragged to within the tolerance of the y of another node's top port
- **THEN** nothing levels

#### Scenario: Incompatible ports still level
- **WHEN** the moved port and the nearby port would be refused by the connection policy
- **THEN** they level all the same

### Requirement: Level candidate choice
On each axis the nearest candidate port SHALL win, ties broken by port ID. A chosen candidate SHALL be kept while it stays within the level tolerance plus a hysteresis margin, so a small pointer jitter does not change the choice, unless another candidate within the tolerance is clearly nearer: less than 0.7 of the distance to the chosen one.

#### Scenario: Nearest candidate wins
- **WHEN** two ports of other nodes are both within the tolerance on the same axis
- **THEN** the node levels with the one nearer to the moved port, and with equal distances the one with the lower port ID

#### Scenario: The choice does not flicker
- **WHEN** the pointer jitters by less than the hysteresis margin around the tolerance of the chosen candidate
- **THEN** the node stays levelled with that candidate

#### Scenario: Approaching another port
- **WHEN** the node is dragged away from the chosen port toward another port on the same level and comes clearly nearer to it
- **THEN** the node levels with that port and the guide runs to it

### Requirement: Alignment reach and targets
Alignment candidates SHALL come from the scene's spatial index by a radius query around the moved node, with a reach of a configurable multiple of the moved node's size, never from a scan of all nodes. Ports of the moved nodes SHALL NOT be targets. Alignment SHALL be off at zooms where the theme hides ports. Its cost SHALL depend on the nodes within reach, not on the size of the graph.

#### Scenario: Beyond the reach
- **WHEN** a port of another node is level with the moved port but farther than the reach
- **THEN** the node does not level with it

#### Scenario: Own ports are not targets
- **WHEN** a node has an input and an output port at the same y and is moved
- **THEN** neither port is a target for the other

#### Scenario: Zoomed out
- **WHEN** the zoom is below the level where ports are hidden
- **THEN** a move does not align and shows no guide

#### Scenario: Cost independent of the graph size
- **WHEN** the same move is made in graphs of 1,000 and of 20,000 nodes with the same nodes within reach
- **THEN** the number of nodes examined is the same and the frame time does not grow with the graph

### Requirement: Alignment guides
While a node is levelled the view SHALL draw one guide line per axis through the aligned ports, in the interaction layer, in the colour of a theme token that has its own CSS custom property. A guide SHALL NOT enter the model, a patch, a snapshot or history, SHALL NOT appear in an image export, and SHALL be gone when the gesture ends or is cancelled.

#### Scenario: A guide while levelled
- **WHEN** a node is levelled with another node's port on the y axis
- **THEN** a horizontal guide is drawn through both ports in the guide colour

#### Scenario: No guide left behind
- **WHEN** the gesture ends, by release, Escape or lost capture
- **THEN** the guide is gone and the document is unchanged apart from the committed move

#### Scenario: Not in the export
- **WHEN** an image of the view is exported while a guide would be shown
- **THEN** the image has no guide

#### Scenario: Themed
- **WHEN** the page sets the guide's custom property
- **THEN** the guide uses that colour after the theme is read

### Requirement: Port snapping
With the option `portSnapping` on, a moved port within the snapping distance, a few CSS pixels, of another node's port SHALL make the node snap on both axes to the position where the two ports coincide. Port snapping SHALL work with every snapping mode, including `off`, and the suppression modifier SHALL turn it off for that gesture.

#### Scenario: Ports coincide
- **WHEN** a node's output port is dragged to within the snapping distance of another node's input port
- **THEN** the node snaps so the two ports are at the same point

#### Scenario: Works without alignment
- **WHEN** the snapping mode is `off` and port snapping is on
- **THEN** a node dragged near a port snaps to it and a node dragged elsewhere follows the pointer exactly

#### Scenario: Suppressed
- **WHEN** the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly

### Requirement: Port snapping targets
Every port of another node SHALL be a port snapping target, whether or not the connection policy would accept a connection between the two ports. The nearest pair SHALL win, ties broken by port ID, and a chosen pair SHALL be kept while it stays within the snapping distance plus a hysteresis margin. Ports of the moved nodes SHALL NOT be targets.

#### Scenario: Any port is a target
- **WHEN** the nearest port is one the connection policy would refuse to connect
- **THEN** the node snaps to it all the same

#### Scenario: Nearest pair wins
- **WHEN** two ports of other nodes are within the snapping distance at different distances
- **THEN** the node snaps to the nearer, and with equal distances to the one with the lower port ID

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports and is moved
- **THEN** neither is a target for the other

### Requirement: Several coinciding pairs
When the node snaps and more than one of its ports coincides with a port of another node, because the geometry of the two nodes matches, each such pair SHALL be shown as coinciding. The nearest pair SHALL decide the position, and the other pairs coincide only when their geometry allows it.

#### Scenario: Two ports match two ports
- **WHEN** a node has two ports with the same spacing as two ports of another node and is dragged so one pair is within the snapping distance
- **THEN** the node snaps and both pairs coincide, and both are shown as coinciding

#### Scenario: Only one pair fits
- **WHEN** only one of two ports can coincide at the snapped position
- **THEN** that pair is shown as coinciding and the other is not

### Requirement: Snapping priority
Where port snapping captures a node it SHALL decide the node's position; elsewhere in the same gesture the snapping mode SHALL decide it, alignment before the grid. Leaving the port snapping zone SHALL return the node to the position the mode gives. No behaviour SHALL require another to be on.

#### Scenario: Zone over alignment
- **WHEN** alignment and port snapping are both on and a node is dragged into the port snapping zone
- **THEN** the node coincides with the port and no alignment guide is shown for that port

#### Scenario: Back to alignment
- **WHEN** the node is then dragged out of the zone but within alignment reach
- **THEN** it is levelled by alignment again

#### Scenario: Grid outside both
- **WHEN** the mode is `grid`, port snapping is on and the node is far from any port
- **THEN** the node snaps to the grid

### Requirement: Alignment in group moves
In a move of several nodes the ports of every moved node SHALL be candidates for levelling, and the levelling offset SHALL apply to all of them so their relative positions are kept. Selected nodes that a capability keeps in place SHALL NOT move and their ports SHALL NOT level.

#### Scenario: One offset for the group
- **WHEN** two selected nodes are dragged and a port of one levels with a target
- **THEN** both move by the same levelled offset

#### Scenario: Locked node stays
- **WHEN** a selection with one locked node is dragged and a port of the locked node is level with a target
- **THEN** the locked node does not move and does not take part
