# Spec Delta

## MODIFIED Requirements

### Requirement: Independent port properties
A port MAY carry a role: an open, non-empty string key supplied by the model, such as `input`, `output` or `bus`. The model SHALL store a role without interpreting it; only a connection policy gives it a meaning. A port without a role is valid. Role, type key, attachment limit and placement SHALL be independent properties: the role SHALL NOT be inferred from the port's position, and the library's geometry SHALL NOT place a port by its role.

#### Scenario: Output drawn on the left
- **WHEN** a port with role `output` is placed on the left side of a node
- **THEN** a policy that reads roles treats it as an output and it is drawn on the left

#### Scenario: Undirected physical port
- **WHEN** a model declares a mechanical port without a role
- **THEN** the port reports no role and no input or output meaning is assumed

#### Scenario: Role change keeps the anchor
- **WHEN** a port's role changes from `input` to `output` and its placement stays the same
- **THEN** its anchor and normal are unchanged

### Requirement: Attachment limits
Ports and composite members SHALL support attachment limits of zero, one, a finite maximum, or unlimited. Limits MAY differ per port, member, and connection kind. A limit of zero SHALL prevent new attachments but SHALL NOT delete existing ones. A port created, added or loaded without a limit SHALL be unlimited, whatever its role.

#### Scenario: Limit reached
- **WHEN** a port with limit one already has a connection and a new connection to it is proposed
- **THEN** the proposal is rejected with an exhausted-capacity reason

#### Scenario: Limit lowered to zero
- **WHEN** a port with one connection has its limit changed to zero
- **THEN** the existing connection remains and new connections to the port are rejected

#### Scenario: No limit given
- **WHEN** a node type declares a port with role `input` and no limit
- **THEN** the created port is unlimited
