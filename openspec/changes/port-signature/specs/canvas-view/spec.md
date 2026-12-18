## MODIFIED Requirements

### Requirement: Card node preset
The library SHALL ship a card node preset with a title, optional secondary label, and labeled ports in horizontal or vertical layout, as a secondary example built on the same geometry and painter contracts.

#### Scenario: Card with labeled ports
- **WHEN** a card node is created with three labeled ports that carry signatures, and a `sideOf` rule places them on its sides
- **THEN** it is drawn with a title and port labels and its ports are pickable
