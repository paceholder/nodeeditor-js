## ADDED Requirements

### Requirement: A failing painter is skipped until something changes
When a node, connection or port painter throws for an entity, the view SHALL NOT call that painter for that entity again until the entity changes, the painter is replaced or the theme changes, and SHALL draw the entity in an error state in the meantime. Other entities SHALL keep rendering with their painters.

#### Scenario: A painter that fails on every call
- **WHEN** a node painter throws on every call and the scene is painted for several frames
- **THEN** the painter was called once, the node shows an error state, and the other nodes are painted

#### Scenario: A fresh try
- **WHEN** the theme changes or the failing painter is replaced
- **THEN** the new painter, or the same painter under the new theme, is called again for that entity

#### Scenario: A failing connection painter
- **WHEN** a connection painter throws on every call
- **THEN** it is called once and the wire is drawn as an error
