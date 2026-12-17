## ADDED Requirements

### Requirement: A node covers the ports beneath it
While ports directly follow nodes in the layer order, as by default, each node SHALL be painted with its own ports, so it hides the ports and labels of nodes painted beneath it. Picking SHALL NOT return a port whose center lies strictly inside a node painted above its own. A port on such a node's edge SHALL stay pickable. With any other layer order no node covers ports.

#### Scenario: Overlapping nodes
- **WHEN** one node lies over a port of another and the user presses there
- **THEN** the port is neither drawn nor picked and the node on top is picked

#### Scenario: Touching nodes
- **WHEN** a port's center lies on the edge of a node above its own
- **THEN** the port is still picked

#### Scenario: Ports configured above all nodes
- **WHEN** the layer order places ports somewhere other than directly after nodes
- **THEN** ports are drawn as one layer and no node covers them

### Requirement: Selected nodes lie on top
The view SHALL draw and pick selected nodes, with their ports, above the nodes that are not selected, keeping the paint order among each. A node SHALL stay on top after a drag for as long as it stays selected and SHALL return to its own place when deselected. This SHALL NOT change the document or add a history entry.

#### Scenario: Dragged under another node's place
- **WHEN** a node is dragged onto a node painted later and released
- **THEN** it stays drawn and picked on top until it is deselected
