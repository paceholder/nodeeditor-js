## MODIFIED Requirements

### Requirement: Port snapping targets
The option `minAngle` SHALL be the smallest angle, in degrees, between the orientations of two ports that may snap; its default is 45 and the value 0 lets every pair snap. The angle SHALL be the smaller of the two ways round, from 0 to 180, so 135 and -45 are 180 apart. A port without an orientation SHALL pair with any. The connection policy SHALL NOT be asked. The nearest allowed pair SHALL win, ties broken by port ID, and be kept within the snapping distance plus a hysteresis margin. Ports of the moved nodes SHALL NOT be targets.

#### Scenario: Any port is a target
- **WHEN** the nearest port is one the connection policy would refuse to connect
- **THEN** the node snaps to it all the same

#### Scenario: Same way by default
- **WHEN** a node's right-hand port is dragged onto another node's right-hand port
- **THEN** the node does not snap to it

#### Scenario: The set is changed
- **WHEN** the app sets `minAngle` to 0 and drags a right-hand port onto another right-hand port
- **THEN** the two ports snap together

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
