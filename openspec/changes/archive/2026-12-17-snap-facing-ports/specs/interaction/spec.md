## MODIFIED Requirements

### Requirement: Port snapping targets
The option `directions` SHALL be the set of port pairs that may snap: `opposite`, `perpendicular` and `co-directional` (facing the same way), by default the first two. A port without a single direction SHALL pair with any. The connection policy SHALL NOT be asked. The nearest allowed pair SHALL win, ties broken by port ID, and be kept within the snapping distance plus a hysteresis margin. Ports of the moved nodes SHALL NOT be targets.

#### Scenario: Any port is a target
- **WHEN** the nearest port is one the connection policy would refuse to connect
- **THEN** the node snaps to it all the same

#### Scenario: Same way by default
- **WHEN** a node's right-hand port is dragged onto another node's right-hand port
- **THEN** the node does not snap to it

#### Scenario: The set is changed
- **WHEN** the app adds `co-directional` to the set and drags a right-hand port onto another right-hand port
- **THEN** the two ports snap together

#### Scenario: Perpendicular ports
- **WHEN** a node's top port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the two ports snap together

#### Scenario: Nearest pair wins
- **WHEN** two ports of other nodes are within the snapping distance at different distances
- **THEN** the node snaps to the nearer, and with equal distances to the one with the lower port ID

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports and is moved
- **THEN** neither is a target for the other
