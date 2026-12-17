## MODIFIED Requirements

### Requirement: Provided value identity and ownership
A provided value SHALL have a stable source identity, a type/schema key, and declared ownership at node or port level. The app SHALL choose ownership; the library SHALL NOT infer it from labels or dependency counts.

#### Scenario: Node-owned and port-owned values
- **WHEN** an app declares `rowCount` owned by a node and `width` owned by one of its ports
- **THEN** the model reports each value with its declared owner and type
