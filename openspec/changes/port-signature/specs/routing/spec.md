## MODIFIED Requirements

### Requirement: Route constraint data
A connection SHALL be able to carry an ordered list of route constraints in world coordinates, stored separately from the automatic route vertices and listed from the connection's first end to its second end. The first constraint kind SHALL be a pinned segment: a horizontal or vertical segment at a fixed coordinate. Constraints SHALL be part of the durable view data: validated on load, kept in snapshots and saved documents, restored by undo and redo, and copied with the connection. A router SHALL receive the constraints of the connection it routes; a router that does not use a constraint SHALL ignore it and the constraint SHALL stay stored.

#### Scenario: Pinned segment survives reload
- **WHEN** a connection with a pinned vertical segment at x = 120 is saved and the document is loaded again
- **THEN** the loaded connection has the same pinned segment and its route passes along x = 120

#### Scenario: Invalid constraint rejected on load
- **WHEN** a snapshot holds a connection whose route constraint has a non-finite coordinate or an unknown constraint kind
- **THEN** loading fails with a validation error naming that connection

#### Scenario: Route kind ignores constraints
- **WHEN** a connection with a pinned segment is routed by a Bezier route
- **THEN** it is drawn as the Bezier curve and its pinned segment is still in the model

### Requirement: Orthogonal route shape
An orthogonal route SHALL consist of horizontal and vertical segments and SHALL use the fewest bends that satisfy port escape and endpoint-node clearance, then the shortest length. Aligned ports facing each other SHALL get one straight segment, offset facing ports an S-shape with its middle segment halfway between them, ports facing the same way a U-shape, and perpendicular ports an L-shape where escape allows.

#### Scenario: Aligned facing ports
- **WHEN** a port facing right and a port facing left lie on the same horizontal line, the left-facing port to the right of the other
- **THEN** the route is one horizontal segment with no bend

#### Scenario: Offset facing ports
- **WHEN** a port facing right at (0, 0) connects to a port facing left at (200, 80)
- **THEN** the route has two bends and its vertical middle segment lies at x = 100

#### Scenario: Ports facing the same way
- **WHEN** two ports both face right and their nodes do not overlap vertically
- **THEN** the route leaves both ports to the right, joins them with one vertical segment beyond the farther port's clearance, and has two bends

#### Scenario: Perpendicular ports
- **WHEN** a port facing right connects to a port facing up that lies to the right of and below it by more than the clearance
- **THEN** the route has one bend

#### Scenario: Rotated node
- **WHEN** the node of the first end is rotated by one quarter turn so that its port, which faced right, faces down
- **THEN** the route's first segment leaves that port downward

### Requirement: Orthogonal route clear of its endpoint nodes
An orthogonal route SHALL NOT pass through the body of either of its endpoint nodes, except for the escape segment at that node's own port. When the other end lies behind the port a route leaves, the route SHALL go around both endpoint nodes, or between them when they are separated by the clearance on both sides, choosing the shorter route with a fixed tie-break. Nodes other than the endpoint nodes SHALL NOT be obstacles for this route.

#### Scenario: Backwards wire goes around
- **WHEN** a port facing right connects to a port facing left on a node to the left of the first port's node, and the two nodes overlap vertically
- **THEN** the route passes above or below both nodes, whichever is shorter, and crosses neither node's body

#### Scenario: Equal detours
- **WHEN** the route above and the route below both endpoint nodes have the same bends and length
- **THEN** the route above is chosen, every time

#### Scenario: Backwards wire between separated nodes
- **WHEN** a backwards wire connects two nodes whose bodies are apart vertically by more than twice the clearance
- **THEN** the route runs between the two nodes instead of around them

#### Scenario: Connection to the same node
- **WHEN** a node's right-facing port is connected to its own left-facing port
- **THEN** the route goes around that node and does not cross its body

#### Scenario: Unrelated node in the way
- **WHEN** an unrelated node lies across the route between two endpoint nodes
- **THEN** the route crosses that node unchanged and its outcome is clear of the endpoint nodes only, never of all obstacles

### Requirement: Escape direction fallback and end-order independence
An orthogonal route SHALL use each port's outward normal as its escape direction, snapped to the nearer axis with horizontal winning a tie. A zero or non-finite normal SHALL use the outward direction of the nearest side of the node's body, and failing that the dominant axis toward the other end. The route SHALL NOT depend on a port's signature or on which end is stored first.

#### Scenario: Diagonal normal
- **WHEN** a port's outward normal points 30 degrees below the positive x axis
- **THEN** the route leaves that port horizontally to the right

#### Scenario: Zero normal
- **WHEN** a port's geometry supplies a zero normal and the anchor lies on the top side of its node's body
- **THEN** the route leaves that port upward and every coordinate is finite

#### Scenario: Swapped ends
- **WHEN** a connection's two ends are stored in the opposite order
- **THEN** its route has the same vertices in reverse order

#### Scenario: Coincident anchors
- **WHEN** a connection's two anchors are at the same world point
- **THEN** routing, bounds and picking complete with finite values

### Requirement: Port escape and clearance
Routes SHALL leave and enter ports along the port's escape direction with configured clearance. The clearance SHALL be configurable per route registration. When two ports face each other closer than twice the clearance, both escape segments SHALL be shortened to half their distance. Endpoint-local exceptions SHALL NOT allow a path through unrelated node interiors.

#### Scenario: Escape direction
- **WHEN** an orthogonal route starts at a port whose normal faces up
- **THEN** its first segment leaves upward for at least the clearance distance

#### Scenario: Clearance per route registration
- **WHEN** one connection kind is registered orthogonal with a clearance of 40 world units and another with the default clearance
- **THEN** routes of the first kind leave and enter their ports for at least 40 world units and routes of the second kind for the default clearance

#### Scenario: Close facing ports
- **WHEN** a right-facing port and a left-facing port face each other 16 world units apart, vertically offset, with a clearance of 20
- **THEN** the route is an S-shape whose middle segment lies 8 world units from each port
