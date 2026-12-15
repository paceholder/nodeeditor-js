## ADDED Requirements

### Requirement: The validator sees the replaced connection
When a proposal comes from a reconnect, the proposal a validator receives SHALL carry the ID of the connection it replaces, so a validator can leave that connection out of its duplicate and capacity checks as the policy does. A proposal that comes from a new connection SHALL carry none. The verdict cache SHALL keep the verdict of a reconnect apart from the verdict of a new connection between the same ports and kind, so one is never answered with the other. The commit-time check of a stored reconnect SHALL find the verdict that the gesture obtained and SHALL NOT ask the validator again.

#### Scenario: Dropping a wire end back on its own port
- **WHEN** the user drags the end of a connection back onto the port it came from, and the backend still holds that connection
- **THEN** the validator receives the proposal with the ID of that connection, can answer that the pair is not a duplicate of another connection, and the reconnect is accepted

#### Scenario: A new connection is not a reconnect
- **WHEN** the user draws a new connection between the same two ports while the first connection exists
- **THEN** the proposal carries no replaced connection, and the validator can reject it as a duplicate

#### Scenario: Two kinds of request, two verdicts
- **WHEN** a verdict is stored for a new connection between two ports, and a reconnect between the same ports and kind is then evaluated
- **THEN** the reconnect is pending until the validator answers it, and the stored verdict is not used for it

#### Scenario: Commit finds the gesture's verdict
- **WHEN** a reconnect with an accepted verdict is committed
- **THEN** the commit-time check finds that verdict and the validator is not called again
