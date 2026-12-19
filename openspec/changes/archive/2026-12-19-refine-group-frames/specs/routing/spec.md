## MODIFIED Requirements

### Requirement: Port escape and clearance
Routes SHALL leave and enter ports along the port's escape direction with configured clearance. When a port lies inside the body its end routes with, the escape segment SHALL run along the escape direction to the edge of that body and the clearance SHALL count from there. The clearance SHALL be configurable per route registration. When two ports face each other closer than twice the clearance, both escape segments SHALL be shortened to half their distance. Endpoint-local exceptions SHALL NOT allow a path through unrelated node interiors.

#### Scenario: Escape direction
- **WHEN** an orthogonal route starts at a port whose normal faces up
- **THEN** its first segment leaves upward for at least the clearance distance

#### Scenario: Clearance per route registration
- **WHEN** one connection kind is registered orthogonal with a clearance of 40 world units and another with the default clearance
- **THEN** routes of the first kind leave and enter their ports for at least 40 world units and routes of the second kind for the default clearance

#### Scenario: Close facing ports
- **WHEN** a right-facing port and a left-facing port face each other 16 world units apart, vertically offset, with a clearance of 20
- **THEN** the route is an S-shape whose middle segment lies 8 world units from each port

#### Scenario: Port inside its body
- **WHEN** an orthogonal route starts at a port facing down that lies 30 world units above the bottom edge of the body its end routes with, with a clearance of 20
- **THEN** its first segment runs straight down for at least 50 world units before its first bend

## ADDED Requirements

### Requirement: A wire that leaves a group stays out of its frame
When one end of a connection belongs to a group and the other end does not belong to that group, the first end SHALL carry the group's frame, and an orthogonal route SHALL keep that end clear of the frame instead of the node's body, so the route leaves the frame along the port's escape direction, makes its first bend outside the frame, and is otherwise clear of the frame as it is of an endpoint node. Routes whose two ends belong to the same group, and routes whose ends belong to no group, SHALL be unchanged. This SHALL apply without an option. A connection SHALL be rerouted when a group whose frame it leaves changes its frame, and when one of its nodes joins or leaves a group. A connection being drawn SHALL treat its loose end as outside the group while the pointer is outside the frame. When no orthogonal route can keep clear of the frame, for example because the other end lies inside it, the connection SHALL be routed as if there were no frame. Other nodes and other groups SHALL NOT be obstacles.

#### Scenario: Bottom port to a port above and to the right
- **WHEN** a member's port facing down is connected to a port facing left on a node outside the group that lies above the member's port and to the right of the frame
- **THEN** the route runs down out of the frame, bends outside it, goes up beside the frame without crossing it, and enters the port from the left

#### Scenario: Perpendicular ports keep one bend
- **WHEN** a member's port facing down is connected to a port facing left on a node outside the group that lies below the frame by more than the clearance and to the right of the port
- **THEN** the route has one bend, below the frame

#### Scenario: Both ends in the group
- **WHEN** two members of the same group are connected
- **THEN** the route is the one it would be without the group

#### Scenario: Other end inside the frame
- **WHEN** a member is connected to a node outside the group that has been moved onto the frame
- **THEN** the route is the one it would be without the group, and it does not double back on itself

#### Scenario: Frame grows
- **WHEN** another member of the group is moved so the frame grows past a leaving wire's first bend
- **THEN** the wire is rerouted and bends outside the new frame
