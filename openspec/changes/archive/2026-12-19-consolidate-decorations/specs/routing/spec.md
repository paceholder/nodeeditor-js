# Spec Delta

## MODIFIED Requirements

### Requirement: Decorations without policy
Path painting SHALL support dashed lines, multiple lanes, and decorations an app adds at a connection's ends or along its path, without embedding connection policy in the painter. Expanded painted bounds SHALL participate in culling.

#### Scenario: Restyle a connection
- **WHEN** a connection is given a dashed style and an arrow at its head
- **THEN** its bindings and policy outcome are unchanged and the arrow is drawn whenever it reaches into the visible area
