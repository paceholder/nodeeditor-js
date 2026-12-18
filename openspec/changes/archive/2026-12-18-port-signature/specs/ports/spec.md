## ADDED Requirements

### Requirement: Port signature
A port MAY carry a signature: any JSON value chosen by the app, such as a string, a list or an object. The model SHALL store a signature, copy it with the port and restore it on undo, and SHALL NOT interpret it. Two signatures are equal when their JSON is deeply equal, whatever the order of object keys. A port without a signature is valid.

#### Scenario: Signature kept as given
- **WHEN** a port is created with the signature `{ "end": "plus", "domain": "electrical" }` and saved and loaded
- **THEN** the loaded port has an equal signature and the model has not interpreted it

#### Scenario: Port without a signature
- **WHEN** a model declares a mechanical port without a signature
- **THEN** the port reports no signature and nothing is assumed about it

### Requirement: Port name
A port MAY carry a name: a non-empty string chosen by the app that names the port within its node, such as `plus` or `in1`. Two ports of one node SHALL NOT share a name, and a change that would give two of them the same name SHALL be rejected. A name is not an identity: the port keeps its ID when its name changes. The library SHALL offer a lookup of a node's port by name.

#### Scenario: Find a pin by name
- **WHEN** a node's ports have the keys `plus` and `minus` and the app looks up `minus`
- **THEN** the lookup returns the port with that name

#### Scenario: Duplicate name
- **WHEN** a second port of the same node is created with the name `plus`
- **THEN** the change is rejected and the node is unchanged

#### Scenario: No such name
- **WHEN** the app looks up a name that no port of the node has
- **THEN** the lookup returns nothing

### Requirement: Signature independent of the other port properties
Signature, type, attachment limit and placement SHALL be independent properties: the signature SHALL NOT be inferred from the port's position, and the library's geometry SHALL NOT place a port by its signature.

#### Scenario: Signature change keeps the placement
- **WHEN** a port's signature changes and its placement stays the same, and no rule of the app reads the signature
- **THEN** its anchor and orientation are unchanged

## MODIFIED Requirements

### Requirement: Attachment limits
Ports and composite members SHALL support attachment limits of zero, one, a finite maximum, or unlimited. Limits MAY differ per port, member, and connection kind. A limit of zero SHALL prevent new attachments but SHALL NOT delete existing ones. A port created, added or loaded without a limit SHALL be unlimited.

#### Scenario: Limit reached
- **WHEN** a port with limit one already has a connection and a new connection to it is proposed
- **THEN** the proposal is rejected with an exhausted-capacity reason

#### Scenario: Limit lowered to zero
- **WHEN** a port with one connection has its limit changed to zero
- **THEN** the existing connection remains and new connections to the port are rejected

#### Scenario: No limit given
- **WHEN** a node type declares a port without a limit
- **THEN** the created port is unlimited

### Requirement: Preview effects of port removal or type change
Before removing a connected port or incompatibly changing its type or signature, the library SHALL provide a preview of the affected bindings. The accepted change SHALL either remove or remap those bindings or be rejected; it SHALL NOT leave dangling references.

#### Scenario: Preview disconnects
- **WHEN** a user requests a type change for a port with two incompatible connections
- **THEN** a preview lists both connections as to-be-removed before anything is committed

#### Scenario: Signature change rechecks connections
- **WHEN** a port's signature changes to a value that the app's compatibility function rejects for one of its connections
- **THEN** the connection policy, with that function, re-checks the port's connections at commit; the change is previewed and committed or rejected like a type change, and no connection the policy rejects is left behind
- **AND** a backend verdict that already exists for one of those connections is not asked for again: it is the backend's judgement, and the backend is the authority, as for a pushed snapshot

## REMOVED Requirements

### Requirement: Independent port properties
**Reason**: A port no longer has a direction; the signature and its independence are stated by "Port signature" and "Signature independent of the other port properties".
**Migration**: Replace `direction` in port specs by a `signature` that the app chooses, or drop it.
