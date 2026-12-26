## MODIFIED Requirements

### Requirement: Direct port lookup while painting
Painting the port glyphs of a node SHALL look up each port directly by its ID, and SHALL learn whether the port is connected by one direct question per port, with work proportional to the number of ports and no list of ports or connections allocated per node.

#### Scenario: Node with many ports
- **WHEN** a node with 200 ports is painted
- **THEN** each port's record is read once, and neither the node's port list nor any list of connections is requested

## ADDED Requirements

### Requirement: Search reuse while panning
While the visible area moves a short way and no entity changes, painting SHALL NOT search the spatial index again in every frame. The entities painted and their order SHALL be the same as with a new search, and a change to any entity SHALL be visible in the next painted frame.

#### Scenario: Short pan
- **WHEN** the view pans by a few pixels per frame over an unchanged graph
- **THEN** most frames make no search of the spatial index, and each paints exactly the entities a new search would return, in the same order

#### Scenario: Edit during a pan
- **WHEN** a node is added inside the visible area between two frames of a pan
- **THEN** the next frame paints it
