# Spec Delta

## MODIFIED Requirements

### Requirement: Several coinciding pairs
When the node snaps and more than one of its ports coincides with a port of another node, because the geometry of the two nodes matches, each such pair SHALL be shown as coinciding, by an outline around the two ports. The outline SHALL have the shape of the larger port and SHALL stay a few CSS pixels outside both at every zoom. The nearest pair SHALL decide the position, and the other pairs coincide only when their geometry allows it.

#### Scenario: Two ports match two ports
- **WHEN** a node has two ports with the same spacing as two ports of another node and is dragged so one pair is within the snapping distance
- **THEN** the node snaps and both pairs coincide, and both are shown as coinciding

#### Scenario: Only one pair fits
- **WHEN** only one of two ports can coincide at the snapped position
- **THEN** that pair is shown as coinciding and the other is not

#### Scenario: Outline of a port with its own shape
- **WHEN** a port is snapped to a port whose type is square and larger than the theme's ports, at any zoom
- **THEN** the outline is a square a few CSS pixels outside that port

#### Scenario: The moved port is the larger one
- **WHEN** a port with a large square shape is snapped onto a small round one
- **THEN** the outline is a square around the large port

### Requirement: A grab point like a port on a wire that can be pulled off
While the grab cue of a connection is shown, the view SHALL draw one solid point in the shape, size and colour of the port of the end that would come loose, on the wire nearest the pointer, never smaller than the wire is wide, and SHALL fade the wire from there up to the edge of that port. The point SHALL be drawn solid whatever the wire's line style is, and it SHALL go away with the cue when the gesture ends or the pointer leaves.

#### Scenario: Point follows the pointer
- **WHEN** the pointer moves along a connection inside a grab zone
- **THEN** the point stays on the wire nearest the pointer, the wire is solid up to it and faded between it and the port, right up to the port's edge and over a selected wire's outline, with the port itself not dimmed

#### Scenario: Taken from a distance
- **WHEN** the pointer is 9 CSS pixels from a connection inside a grab zone
- **THEN** the cue is shown, and a drag from there pulls that end off

#### Scenario: Cue gone
- **WHEN** the gesture starts or the pointer leaves the zone
- **THEN** the point is gone with the rest of the cue

### Requirement: A dragged wire end shows a point
While a connect gesture draws a new connection or a reconnect gesture moves one end of a connection, the view SHALL draw one solid point at the loose end, the same point the grab cue draws on a wire. It SHALL have the shape, size and colour of the port the end was pulled off, or of the port a new connection starts from. The point SHALL go away when the gesture ends.

#### Scenario: Drawing a connection
- **WHEN** the user drags a new connection from a port over empty canvas
- **THEN** a solid port-shaped point is drawn at the pointer end of the provisional line

#### Scenario: Gesture ends
- **WHEN** the gesture is committed or cancelled
- **THEN** the point is gone

#### Scenario: A square port
- **WHEN** a connection is drawn from a port whose type is square and green
- **THEN** the point at the loose end is a green square of that port's size
