# Spec Delta

## MODIFIED Requirements

### Requirement: Independent labels and decorations
Node title, optional secondary label, port labels, tooltip/inspector metadata, and status SHALL be independently updatable. A node's status SHALL be either absent, meaning valid, or a level, error or warning, with an optional message. Updating status SHALL NOT require replacing the node or changing its identity.

#### Scenario: Status update keeps identity
- **WHEN** an app sets a node's status to an error with the message "Script failed"
- **THEN** the node keeps its ID, payload, connections, and selection, and only its status changes

#### Scenario: Status saved with its message
- **WHEN** a node with a warning status and a message is saved and loaded
- **THEN** the loaded node has the same level and message

#### Scenario: Unknown level rejected
- **WHEN** a snapshot gives a node a status whose level is neither error nor warning
- **THEN** loading reports a malformed record naming that node
