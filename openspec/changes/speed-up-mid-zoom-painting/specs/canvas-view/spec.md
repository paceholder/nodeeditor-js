## MODIFIED Requirements

### Requirement: No dots at connection ends
Every built-in connection painter, the preset and the one used for a connection kind without a painter of its own, SHALL draw only the connection's line. Ports show whether they are connected, so no dot SHALL be drawn at a connection's ends.

#### Scenario: Plain line
- **WHEN** a connection is drawn with the preset painter
- **THEN** nothing is drawn at its ends beyond the line itself

#### Scenario: Kind without a painter
- **WHEN** a connection of a kind with no registered painter is drawn
- **THEN** it looks the same as with the preset painter
