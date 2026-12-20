## MODIFIED Requirements

### Requirement: Unconfirmed flag per entity
The item state of a view SHALL tell painters, for each node, port and connection, whether it is unconfirmed: a pending edit or placeholder touches it and the backend has not yet confirmed it. The library SHALL NOT ship a visual treatment for it.

#### Scenario: Unconfirmed node
- **WHEN** a move of node A is pending
- **THEN** the item state reports A as unconfirmed, other nodes as confirmed, and A as confirmed after the backend accepts the edit
