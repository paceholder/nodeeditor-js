## MODIFIED Requirements

### Requirement: Selection
The view SHALL support single, additive, and toggle selection, clear selection, and marquee selection with documented containment or intersection behavior. Nodes and connections SHALL be selectable together. A marquee SHALL replace the selection, with Shift or without; with the primary modifier it SHALL toggle what it selects, and with Shift and the primary modifier it SHALL only add.

#### Scenario: Additive selection
- **WHEN** the user clicks a node, then clicks a connection with the additive modifier
- **THEN** both the node and the connection are selected

#### Scenario: Marquee containment
- **WHEN** the user drags a marquee in containment mode that fully covers one node and partially covers another
- **THEN** only the fully covered node is selected

#### Scenario: Clear selection
- **WHEN** the user clicks empty canvas without modifiers
- **THEN** the selection becomes empty

#### Scenario: Shift marquee starts a new selection
- **WHEN** one node is selected and the user draws a marquee with Shift around another
- **THEN** only the other node is selected

#### Scenario: Shift and the primary modifier add
- **WHEN** the user draws a marquee with Shift and the primary modifier over a selected node and an unselected one
- **THEN** both are selected
