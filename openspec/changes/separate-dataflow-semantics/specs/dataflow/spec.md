# Spec Delta

## ADDED Requirements

### Requirement: Optional dataflow entry point
The library SHALL offer the dataflow layer as the optional entry point `@paceholder/nodeeditor-js/dataflow`. It SHALL give the roles `input` and `output` their dataflow meaning through a connection policy preset and port helpers, and SHALL NOT move, compute or schedule values. It SHALL be built only on public core names, have no side effects at import time and need no DOM.

#### Scenario: Core without dataflow
- **WHEN** an app builds a model and a view without importing the dataflow entry point
- **THEN** no port is treated as an input or an output

### Requirement: Dataflow policy preset
The dataflow policy SHALL be the default connection policy with the role rule `output` to `input`. It SHALL accept an output-to-input connection with equal type keys and store it with `from` on the output, SHALL reject an output-to-output or input-to-input proposal with `role-mismatch`, SHALL let ports without a role join only each other, SHALL reject self-loops and duplicate endpoint pairs unless enabled by options, and SHALL allow cycles through different nodes. Directed and role-less connections MAY coexist in one graph.

#### Scenario: Valid directed connection
- **WHEN** an output of type `signal` is connected to an empty input of type `signal` on another node
- **THEN** the dataflow policy accepts it

#### Scenario: Drawn from the input
- **WHEN** the user draws from an input to an output of the same type
- **THEN** the connection is stored with `from` on the output

#### Scenario: Wrong roles
- **WHEN** an output is connected to another output
- **THEN** the dataflow policy rejects it with `role-mismatch`

#### Scenario: Cycle allowed
- **WHEN** a connection closes a cycle through three different nodes
- **THEN** the dataflow policy accepts it

### Requirement: Dataflow port helpers
The dataflow entry point SHALL provide `inputPort(typeKey, options)` and `outputPort(typeKey, options)`, which return port specs. An input port SHALL have role `input`, a limit of one and placement on the left side; an output port SHALL have role `output`, an unlimited limit and placement on the right side. Options SHALL be able to set the label and to replace the limit and the placement.

#### Scenario: Input already occupied
- **WHEN** a node type declares a port with `inputPort("signal")` and a second connection targets that input under the dataflow policy
- **THEN** the proposal is rejected with an exhausted-capacity reason

#### Scenario: Vertical layout
- **WHEN** a node type declares `inputPort("signal", { placement: { side: "top" } })`
- **THEN** the port has role `input`, a limit of one, and its anchor is on the top side
