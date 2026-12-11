## ADDED Requirements

### Requirement: Refusal reasons in words
The default policy's rejection messages SHALL name a port by its label and the node it belongs to by its title, so the connect preview can show them to people. A port without a label SHALL fall back to its ID and a node without a title to its type. Rejection codes and the entity IDs SHALL be unchanged.

#### Scenario: Full input
- **WHEN** an output is dragged to the input labelled `in` of a node titled `Mixer` that already has its one connection
- **THEN** the rejection's message names `in` and `Mixer`, not their IDs, and its code is `capacity-exhausted`

#### Scenario: Direction mismatch
- **WHEN** an input labelled `a` of `Mixer` is dragged to an input labelled `in` of `Output`
- **THEN** the message names both ports and both nodes in words

### Requirement: Host refusal code
The rejection codes SHALL include `host-refused` for a host validator that refuses a connection for a reason of its own. The connect preview SHALL show a `host-refused` target as incompatible, with the validator's message, not as unavailable.

#### Scenario: Validator refuses
- **WHEN** a validator answers a proposal with a `host-refused` rejection and the message "The plant refuses this link"
- **THEN** the target is shown as incompatible with that message, and releasing there emits one `connection-rejected` event carrying the code and message
