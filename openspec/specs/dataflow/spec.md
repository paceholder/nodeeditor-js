# dataflow Specification

## Purpose

TBD - created by archiving change add-dataflow-entry. Update Purpose after archive.

## Requirements

### Requirement: Optional dataflow entry point
The library SHALL offer an optional entry point `@paceholder/nodeeditor-js/dataflow` that gives the words input and output a meaning. In this capability a port's signature is the free JSON value an app stores on a port; a port is an input when its signature is an object whose field `flow` is `"input"`, an output when that field is `"output"`, and has no flow otherwise. The entry point SHALL be built only from names that the core entry point `@paceholder/nodeeditor-js` exports, SHALL have no side effects at import time and SHALL need no DOM. It SHALL NOT move, compute or schedule values.

#### Scenario: Headless import
- **WHEN** a script running in Node without a DOM imports the dataflow entry point and builds a model with its policy and port helpers
- **THEN** the import has no side effect and the model accepts an output-to-input connection

### Requirement: Dataflow connection rule
The dataflow entry point SHALL provide `policy(options)`, which returns the library's default connection policy with the dataflow rule as its `compatible` function, and SHALL export that rule as `compatible`. The options SHALL accept the default policy's switches for self-loops, parallel connections and the connection kind, and no `compatible`. The rule SHALL give the same verdict for either order of the two ports. Two ports SHALL be compatible only when their types are equal and either one is an output and the other an input, or neither has a flow. Two inputs, two outputs, and a port with a flow next to a port without one SHALL be refused with a reason in words that names both ports by their label, else their name, else their ID, and says what is wrong; the policy reports such a refusal with the rejection code `incompatible`. Cycles through different nodes SHALL be allowed, and self-loops and duplicates SHALL follow the default policy's switches.

#### Scenario: Valid directed connection
- **WHEN** an output of type `signal` is connected to an empty input of type `signal` on another node under the dataflow policy
- **THEN** the connection is accepted

#### Scenario: Drawn from the input
- **WHEN** the user draws from an input to an output of the same type
- **THEN** the connection is accepted, with its ends in the order drawn

#### Scenario: Wrong flows
- **WHEN** an output is connected to another output, or an input to another input
- **THEN** the proposal is rejected with the code `incompatible` and a reason that names both ports

#### Scenario: Ports without flow
- **WHEN** two ports without a flow and of equal type are connected, and then one of them is connected to an input of that type
- **THEN** the first connection is accepted and the second is rejected with the code `incompatible`

#### Scenario: Cycle allowed
- **WHEN** a connection closes a cycle through three different nodes
- **THEN** the dataflow policy accepts it

#### Scenario: Input already occupied
- **WHEN** an input made by `inputPort` already has a connection and a second output is connected to it
- **THEN** the proposal is rejected with the code `capacity-exhausted`

### Requirement: Dataflow port helpers
The dataflow entry point SHALL provide `inputPort(type, options)` and `outputPort(type, options)`, which return node-type port specs. An input port spec SHALL have the signature `{ flow: "input" }` and a limit of one; an output port spec SHALL have the signature `{ flow: "output" }` and an unlimited limit. The options SHALL be able to set the name, label, limit and placement, and extra signature fields, which are merged with `flow`; `flow` itself SHALL NOT be overridden by the options.

#### Scenario: Port specs
- **WHEN** a node type declares `inputPort("signal", { name: "in", signature: { socket: "image" } })` and `outputPort("signal")`
- **THEN** the first spec has the type `signal`, the name `in`, the signature `{ flow: "input", socket: "image" }` and a limit of one, and the second has the signature `{ flow: "output" }` and no limit

### Requirement: Dataflow card sides
The dataflow entry point SHALL provide `card(options)`, which returns the library's card geometry with a side rule that puts inputs on one side and outputs on another. By default inputs SHALL sit on the left and outputs on the right. The options `inputs` and `outputs` SHALL each name a side (`left`, `right`, `top` or `bottom`); `layout: "vertical"` SHALL put inputs on the top and outputs on the bottom unless those options name other sides, and SHALL lay the card out vertically. Every other option of the card geometry SHALL be passed on; a side rule the app passes SHALL decide the ports without a flow, and without one those ports SHALL take the card's default sides. A port with a placement of its own SHALL keep it.

#### Scenario: Default sides
- **WHEN** a node with two inputs and one output is laid out by `card()`
- **THEN** both inputs sit on the left edge in model order and the output sits on the right edge

#### Scenario: Vertical layout
- **WHEN** the same node is laid out by `card({ layout: "vertical" })`
- **THEN** the inputs sit on the top edge and the output on the bottom edge

#### Scenario: Inputs on top, outputs on the right
- **WHEN** the same node is laid out by `card({ inputs: "top", outputs: "right" })`
- **THEN** the inputs sit on the top edge and the output on the right edge

### Requirement: Dataflow readers
The dataflow entry point SHALL provide readers over a graph reader: `outputOf(reader, connection)` and `inputOf(reader, connection)` SHALL return the end of the connection (its node and port IDs) whose port is an output, or an input, when exactly one end is, and nothing otherwise; `inputsOf(reader, node)` and `outputsOf(reader, node)` SHALL return the node's input or output port records in the node's port order; `flowOf(port)` SHALL return `"input"`, `"output"` or nothing for a port record or port spec. The readers SHALL NOT depend on the order of a connection's ends.

#### Scenario: Ends by flow
- **WHEN** a connection was drawn from an input to an output
- **THEN** `outputOf` returns the end on the output and `inputOf` the end on the input

#### Scenario: Ports by flow
- **WHEN** a node has ports in the order input, output, input, and a port without a flow
- **THEN** `inputsOf` returns the two inputs in that order and `outputsOf` the one output

### Requirement: Dataflow connection direction
The dataflow entry point SHALL provide `direction`, a connection direction policy. It SHALL give a connection between an output and an input one way, from the output's port as tail to the input's port as head, whichever end was drawn first. It SHALL give any other connection no direction.

#### Scenario: Drawn from the input
- **WHEN** a connection was drawn from an input to an output and the model's direction policy is `direction`
- **THEN** the connection's tail is the output's port and its head the input's port

#### Scenario: Two outputs
- **WHEN** a connection joins two outputs
- **THEN** it has no direction

### Requirement: Core stays free of dataflow
Core, view and react SHALL NOT import the dataflow entry point, and core SHALL NOT read a port's signature. An app that does not import the dataflow entry point SHALL see no port treated as an input or an output.

#### Scenario: Core without dataflow
- **WHEN** an app builds a model with the default policy and ports whose signatures are `{ flow: "output" }` and `{ flow: "output" }`
- **THEN** the default policy accepts the connection, since it never reads a signature

#### Scenario: Built core has no dataflow code
- **WHEN** the package is built
- **THEN** the core entry's output holds no code from the dataflow entry
