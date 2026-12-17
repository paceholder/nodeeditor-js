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
