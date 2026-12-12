# Spec Delta

## ADDED Requirements

### Requirement: Generic default policy
The library SHALL ship a default connection policy that gives no meaning to port roles unless role rules are passed to it. It SHALL accept a connection between two different ports with equal type keys and SHALL reject a self-loop, a duplicate endpoint pair and a port whose attachment limit is reached, with self-loops and parallel connections allowed by options. A duplicate SHALL be found in either endpoint order. Cycles SHALL be allowed. The order in which the user draws a connection that the policy does not orient SHALL NOT change its meaning or identity.

#### Scenario: Same type, any roles
- **WHEN** a port with role `output` is connected to another port with role `output` of the same type key under the default policy without role rules
- **THEN** the default policy accepts it

#### Scenario: Different types
- **WHEN** a `hydraulic` port is connected to a `thermal` port
- **THEN** the default policy rejects it with a type-mismatch reason

#### Scenario: Drawing order irrelevant
- **WHEN** the same connection is drawn from A to B in one model and from B to A in another, without role rules
- **THEN** both models consider the connections equivalent for duplicate detection and policy checks

#### Scenario: Cycle allowed
- **WHEN** a connection closes a cycle through three different nodes
- **THEN** the default policy accepts it

### Requirement: Role rules
The default policy SHALL accept optional role rules: an ordered list of role pairs, each naming a `from` role and a `to` role that may meet. With role rules, two ports SHALL meet only if their roles match a pair in either order, or if neither port has a role; any other proposal SHALL be rejected with the code `role-mismatch`. A proposal that matches a pair the other way round SHALL be accepted with its ends turned round, so the stored `from` end has the pair's `from` role. Commit revalidation SHALL reject a stored connection whose ends are not in that order with `role-mismatch`.

#### Scenario: Pair matched as drawn
- **WHEN** role rules allow `output` to `input` and the user draws from an `output` port to an `input` port of the same type
- **THEN** the connection is accepted with `from` on the output

#### Scenario: Pair matched the other way round
- **WHEN** the user draws from the `input` port to the `output` port
- **THEN** the connection is accepted with `from` on the output and `to` on the input

#### Scenario: No pair matches
- **WHEN** role rules allow only `output` to `input` and two `output` ports are proposed
- **THEN** the proposal is rejected with `role-mismatch` and a message that names both ports with their roles

#### Scenario: Ports without roles
- **WHEN** role rules are given and two ports without a role and with equal type keys are proposed
- **THEN** the proposal is accepted, and a port without a role proposed with a port that has one is rejected with `role-mismatch`

## MODIFIED Requirements

### Requirement: Replaceable connection policy
The library SHALL ship a documented default connection policy and SHALL let app code replace or extend type compatibility, role rules, cardinality, detach permission, and connection kind. The policy, not the model structure, decides whether a connection is valid.

#### Scenario: Host policy replaces default
- **WHEN** app code installs a policy that allows a signal output to connect to a hydraulic input
- **THEN** that connection is accepted even though the default policy would reject it

### Requirement: Refusal reasons in words
The default policy's rejection messages SHALL name a port by its label and the node it belongs to by its title, so the connect preview can show them to people. A port with a role SHALL be named with its role in front of its label. A port without a label SHALL fall back to its ID and a node without a title to its type. Rejection codes and the entity IDs SHALL be unchanged.

#### Scenario: Full input
- **WHEN** an output is dragged to the port labelled `in` of a node titled `Mixer` that already has its one connection
- **THEN** the rejection's message names `in` and `Mixer`, not their IDs, and its code is `capacity-exhausted`

#### Scenario: Direction mismatch
- **WHEN** role rules allow only `output` to `input` and a port with role `input` labelled `a` of `Mixer` is dragged to a port with role `input` labelled `in` of `Output`
- **THEN** the message names both roles, both ports and both nodes in words

### Requirement: Connection identity independent of presentation
A connection's identity SHALL be independent of its path, paint style, labels, and, for a connection the policy does not orient, endpoint order. Restyling or rerouting SHALL NOT recreate the connection.

#### Scenario: Restyle keeps identity
- **WHEN** a connection's style is changed from solid to dashed and its route is edited
- **THEN** it keeps the same ID and endpoints and no remove/add pair appears in the patch

## REMOVED Requirements

### Requirement: Default directed preset
**Reason**: Output-to-input matching is dataflow meaning; it moves to the optional dataflow entry point (requirement "Dataflow policy preset" of the `dataflow` capability), built on role rules.
**Migration**: Install `createDataflowPolicy()` from `@paceholder/nodeeditor-js/dataflow` as the model's connection policy, and declare ports with `inputPort` and `outputPort`.

### Requirement: Default undirected preset
**Reason**: With no direction in the core, what this preset described is the generic default policy (requirement "Generic default policy").
**Migration**: Drop `direction: "undirected"` from port specs; ports without a role behave as undirected ports did.
