## ADDED Requirements

### Requirement: The default policy can name the kind from the ports
The default connection policy SHALL accept an optional function `kindOf` that receives the two ports of an accepted proposal, in the plan's orientation, and returns the connection kind. The policy SHALL use it only when the proposal names no kind. Without the option the kind of the plan SHALL stay `default`. A policy written by the app SHALL stay free to set the kind in its plan.

#### Scenario: Equal types give the type as the kind
- **WHEN** a default policy with `kindOf` set to `kindFromSharedType` accepts a connection between two ports of type `signal`
- **THEN** the plan and the connection that is created have the kind `signal`

#### Scenario: A kind named by the proposal wins
- **WHEN** the proposal names the kind `power` and the policy has `kindOf`
- **THEN** the plan has the kind `power` and `kindOf` is not asked

#### Scenario: No option, no change
- **WHEN** a default policy without `kindOf` accepts a connection between two ports of type `signal`
- **THEN** the kind of the plan is `default`

#### Scenario: Orientation
- **WHEN** an input is dragged to an output and `kindOf` is asked
- **THEN** its first argument is the output port and its second the input port

### Requirement: A ready-made kind from a shared type
The library SHALL ship a function `kindFromSharedType` with the shape of `kindOf` that returns the `typeKey` of both ports when they are equal and `default` when they differ.

#### Scenario: Different types give the general kind
- **WHEN** `kindFromSharedType` is given two ports with different types
- **THEN** it returns `default`
