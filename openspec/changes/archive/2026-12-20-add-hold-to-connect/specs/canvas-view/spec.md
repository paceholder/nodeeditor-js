## MODIFIED Requirements

### Requirement: A selected connection is a plain outline
A selected connection SHALL be drawn as the connection's own line, unchanged, over a wider line in the theme's selection colour whose width is the connection width plus the selection width on each side. A connection whose ends lie on one point, for which no wire is drawn, SHALL show a selection outline around its ports instead. Neither SHALL have no blur, glow or shadow. The guides SHALL describe it this way.

#### Scenario: Selected connection
- **WHEN** a connection is selected
- **THEN** its own line keeps its colour, width and dash, and a solid line in the selection colour is visible on both sides of it, with no soft edge
