## ADDED Requirements

### Requirement: Model-wide capability defaults
The model SHALL accept default capabilities for every node as an option. They SHALL be the lowest layer of capability resolution above the library default: read-only mode, the host policy, the node's own override and its type's default SHALL each win over them, in that order. An action no layer decides SHALL stay allowed, except resize, which the library denies unless a layer allows it.

#### Scenario: Resize off for every node
- **WHEN** the model is created with the default `resize: false` and a node type declares nothing about resize
- **THEN** a resize of any node of that type is rejected with `capability-denied`

#### Scenario: A type overrides the default
- **WHEN** the same model has a type that declares `resize: true`
- **THEN** nodes of that type can be resized, and a node record that sets `resize: false` cannot

#### Scenario: Read-only still wins
- **WHEN** a model is read-only and the default says `move: true`
- **THEN** every edit is still rejected as read-only

### Requirement: Refusing creation for the whole model
With the default `create: false`, creation commands SHALL be refused up front with `not-creatable`: create node, paste and duplicate, whether or not creation is delegated to the host, and the command SHALL report itself unavailable to the view. A node type that declares `creatable: true` SHALL be exempt. Creation by the host itself, through a pushed snapshot, SHALL NOT be affected.

#### Scenario: Delegated creation refused before the host
- **WHEN** creation is delegated, the default is `create: false`, and the user pastes a node
- **THEN** the paste is rejected with `not-creatable`, the delegate is not called and nothing is shown

#### Scenario: Menus show it unavailable
- **WHEN** the default is `create: false`
- **THEN** the create, paste and duplicate commands report unavailable with that reason

#### Scenario: A pushed snapshot can still add nodes
- **WHEN** the default is `create: false` and the host pushes a snapshot with a new node
- **THEN** the node appears
