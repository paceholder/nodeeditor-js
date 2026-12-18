## MODIFIED Requirements

### Requirement: Port snapping targets
The option `minAngle` SHALL be the smallest angle, in degrees, between the orientations of two ports that may snap; its default is 45 and the value 0 lets every pair snap. The angle SHALL be the smaller of the two ways round, from 0 to 180, so 135 and -45 are 180 apart. A port without an orientation SHALL pair with any. The connection policy SHALL NOT be asked. The nearest allowed pair SHALL win, ties broken by port ID, and be kept within the snapping distance plus a hysteresis margin. Ports of the moved nodes SHALL NOT be targets. A `minAngle` that is not a finite number from 0 to 180 is programmer misuse and SHALL throw when the options are given.

#### Scenario: Any port is a target
- **WHEN** the nearest port is one the connection policy would refuse to connect
- **THEN** the node snaps to it all the same

#### Scenario: Same way by default
- **WHEN** a node's right-hand port is dragged onto another node's right-hand port
- **THEN** the node does not snap to it

#### Scenario: The set is changed
- **WHEN** the app sets `minAngle` to 0 and drags a right-hand port onto another right-hand port
- **THEN** the two ports snap together

#### Scenario: Angle out of range
- **WHEN** the app sets `minAngle` to 200, a negative number or a value that is not a finite number
- **THEN** setting the options throws and the options in force stay as they were

#### Scenario: Perpendicular ports
- **WHEN** a node's top port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the two ports snap together

#### Scenario: Diagonal ports
- **WHEN** a port oriented at 45 degrees is dragged onto ports oriented at 45, 90 and 225 degrees in turn
- **THEN** it does not snap to the first, which is 0 degrees away, and snaps to the second and the third, which are 45 and 180 degrees away

#### Scenario: Orientations are normalized
- **WHEN** a port is oriented at -45 degrees and another at 135
- **THEN** they are 180 degrees apart and may snap

#### Scenario: Nearest pair wins
- **WHEN** two ports of other nodes are within the snapping distance at different distances
- **THEN** the node snaps to the nearer, and with equal distances to the one with the lower port ID

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports and is moved
- **THEN** neither is a target for the other

### Requirement: Port levelling
While a node is moved in `alignment` mode, a moved port SHALL level with another node's port only on an axis both ports use: y for a horizontal outward normal, x for a vertical one, both for a port without an orientation. It SHALL level only within the level tolerance of the target's coordinate, about one port circle in screen pixels at the current zoom. Levelling SHALL NOT consult the connection policy.

#### Scenario: Horizontal ports share y
- **WHEN** a node's right-hand port is dragged to within the tolerance of the y of another node's left-hand port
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

### Requirement: Alignment reach and targets
Alignment candidates SHALL come from the scene's spatial index by a radius query around the moved node, with a reach of a configurable multiple of the moved node's size, never from a scan of all nodes. Ports of the moved nodes SHALL NOT be targets. Alignment SHALL be off at zooms where the theme hides ports. Its cost SHALL depend on the nodes within reach, not on the size of the graph.

#### Scenario: Beyond the reach
- **WHEN** a port of another node is level with the moved port but farther than the reach
- **THEN** the node does not level with it

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports at the same y and is moved
- **THEN** neither port is a target for the other

#### Scenario: Zoomed out
- **WHEN** the zoom is below the level where ports are hidden
- **THEN** a move does not align and shows no guide

#### Scenario: Cost independent of the graph size
- **WHEN** the same move is made in graphs of 1,000 and of 20,000 nodes with the same nodes within reach
- **THEN** the number of nodes examined is the same and the frame time does not grow with the graph

### Requirement: Port snapping
With the option `portSnapping` on, a moved port within the snapping distance, a few CSS pixels, of another node's port SHALL make the node snap on both axes to the position where the two ports coincide. Port snapping SHALL work with every snapping mode, including `off`, and the suppression modifier SHALL turn it off for that gesture.

#### Scenario: Ports coincide
- **WHEN** a node's right-hand port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the node snaps so the two ports are at the same point

#### Scenario: Works without alignment
- **WHEN** the snapping mode is `off` and port snapping is on
- **THEN** a node dragged near a port snaps to it and a node dragged elsewhere follows the pointer exactly

#### Scenario: Suppressed
- **WHEN** the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly
