## ADDED Requirements

### Requirement: A selected connection is a plain outline
A selected connection SHALL be drawn as the connection's own line, unchanged, over a wider line in the theme's selection colour whose width is the connection width plus the selection width on each side. It SHALL have no blur, glow or shadow. The guides SHALL describe it this way.

#### Scenario: Selected connection
- **WHEN** a connection is selected
- **THEN** its own line keeps its colour, width and dash, and a solid line in the selection colour is visible on both sides of it, with no soft edge
