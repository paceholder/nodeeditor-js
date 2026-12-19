## ADDED Requirements

### Requirement: Dataflow connection direction
The dataflow entry point SHALL provide `direction`, a connection direction policy. It SHALL give a connection between an output and an input one way, from the output's port as tail to the input's port as head, whichever end was drawn first. It SHALL give any other connection no direction.

#### Scenario: Drawn from the input
- **WHEN** a connection was drawn from an input to an output and the model's direction policy is `direction`
- **THEN** the connection's tail is the output's port and its head the input's port

#### Scenario: Two outputs
- **WHEN** a connection joins two outputs
- **THEN** it has no direction
