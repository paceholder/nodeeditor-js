# connection-policy Specification

## Purpose

Defines how proposed connections are validated: the replaceable connection policy, the
generic default policy and its compatibility function, structured outcomes, commit-time
revalidation, and the guarantee that every input route uses the same policy.

## Requirements

### Requirement: Replaceable connection policy
The library SHALL ship a documented default connection policy and SHALL let apps replace or extend type compatibility, direction rules, cardinality, detach permission, and connection kind. The policy, not the model structure, decides whether a connection is valid.

#### Scenario: App policy replaces default
- **WHEN** an app installs a policy that allows a signal output to connect to a hydraulic input
- **THEN** that connection is accepted even though the default policy would reject it

### Requirement: Default directed preset
For directed ports the default policy SHALL accept output-to-input connections with equal type keys, allow one attachment per input and many per output, reject self-loops and duplicate endpoint pairs, and allow cycles through different nodes.

#### Scenario: Valid directed connection
- **WHEN** an output of type `signal` is connected to an empty input of type `signal` on another node
- **THEN** the default policy accepts it

#### Scenario: Wrong direction
- **WHEN** an output is connected to another output
- **THEN** the default policy rejects it with a direction reason

#### Scenario: Input already occupied
- **WHEN** a second connection targets an input that already has one
- **THEN** the default policy rejects it with an exhausted-capacity reason

#### Scenario: Cycle allowed
- **WHEN** a connection closes a cycle through three different nodes
- **THEN** the default policy accepts it

### Requirement: Default undirected preset
For ports declared `undirected`, the default policy SHALL accept connections between undirected ports with equal type keys. The order in which the user draws an undirected connection SHALL NOT change its meaning or identity. Directed and undirected connections MAY coexist in one graph.

#### Scenario: Same physical domain
- **WHEN** an undirected `mechanical` port is connected to another undirected `mechanical` port
- **THEN** the default policy accepts it

#### Scenario: Different domains
- **WHEN** an undirected `hydraulic` port is connected to an undirected `thermal` port
- **THEN** the default policy rejects it with a type-mismatch reason

#### Scenario: Drawing order irrelevant
- **WHEN** the same undirected connection is drawn from A to B in one model and from B to A in another
- **THEN** both models consider the connections equivalent for duplicate detection and policy checks

### Requirement: Policy-controlled topology features
Self-loops, parallel connections, directed cycles, and undirected connections SHALL be permitted or forbidden by policy, not by model structure. Parallel connections SHALL have distinct IDs and be individually selectable and reconnectable.

#### Scenario: Parallel connections enabled
- **WHEN** a policy allows parallel connections and two connections join the same port pair
- **THEN** each connection has its own ID and can be selected and reconnected independently

### Requirement: One policy for all input routes
Pointer gestures, keyboard commands, programmatic edits, paste, and replacement SHALL all be validated by the same active policy. No input route SHALL bypass required validation.

#### Scenario: API cannot bypass policy
- **WHEN** a program submits a connect command that the active policy rejects for pointer gestures
- **THEN** the command is rejected with the same reason

### Requirement: Structured policy outcomes
Policy evaluation SHALL return one of: accept with a connection plan, reject with a reason, choice required (with the alternatives), or pending/unverified. A Boolean alone SHALL NOT be the policy contract. A pending outcome SHALL be resolvable: it becomes accept or reject when the connection validator's verdict arrives, and until then the target SHALL NOT be shown or committed as accepted. Each alternative of a choice-required outcome SHALL carry a key that is unique within that outcome and stable across repeated evaluations of the same proposal against the same graph, and MAY carry a display label. A proposal that names one of those keys SHALL be evaluated to that alternative and accepted, or else rejected. A connect command that names a key SHALL be planned through the same policy, so a chosen alternative is validated like any other connection. If the policy still answers choice required for a named key, the command SHALL be rejected with a choice-required reason instead of picking.

#### Scenario: Validator unavailable
- **WHEN** a policy depends on a connection validator that has not answered yet
- **THEN** the outcome is pending/unverified and the target is not shown as accepted

#### Scenario: Pending becomes accepted
- **WHEN** the validator then answers that the proposal is valid
- **THEN** the same proposal evaluates to accept with the policy's plan

#### Scenario: Ambiguous mapping
- **WHEN** a policy finds two valid member mappings for a proposed connection
- **THEN** it returns choice-required listing both mappings instead of picking one

#### Scenario: Alternatives carry keys
- **WHEN** a policy offers two connection kinds for one port pair and the same proposal is evaluated twice on an unchanged graph
- **THEN** both evaluations list two alternatives with the same two distinct keys in the same order

#### Scenario: Connect with a chosen alternative
- **WHEN** a connect command names the key of the second alternative
- **THEN** one connection of that alternative's kind is created as one history entry, and the commit-time validation accepts it

#### Scenario: Unknown or unresolved key
- **WHEN** a connect command names a key the policy does not recognize, or the policy answers choice-required again
- **THEN** the command is rejected with a reason and no connection is created

### Requirement: Commit-time revalidation
A connection SHALL be revalidated at commit against current entity revisions and permissions. A preview accepted earlier SHALL NOT guarantee acceptance at commit. Commit revalidation SHALL be synchronous and use the verdict cache; a proposal whose current verdict is missing or pending at commit SHALL be rejected with the pending-validation reason, except for undo and redo, which restore a state that was accepted before and SHALL NOT be rejected for a missing verdict (a cached rejection still applies).

#### Scenario: Target filled during gesture
- **WHEN** a target input becomes occupied by another edit after the preview showed it compatible
- **THEN** the commit is rejected with an exhausted-capacity reason and no connection is created

#### Scenario: Programmatic connect without a verdict
- **WHEN** a program submits a connect command for a proposal the validator has not answered
- **THEN** the command is not accepted, the result is the unverified outcome, and no connection is created

#### Scenario: Paste without verdicts
- **WHEN** a fragment with two connections is pasted and the validator has answered neither
- **THEN** the result is the unverified outcome listing both proposals and nothing is pasted

#### Scenario: Undo restores a connection
- **WHEN** a deleted connection is restored by undo after its cache entry was evicted
- **THEN** the undo is not rejected for the missing verdict

### Requirement: No implicit conversions
Type conversions or insertion of auxiliary nodes SHALL appear explicitly in the connection plan. The library SHALL NOT invent casts, default values, adapters, or extra nodes solely to make a connection valid.

#### Scenario: App-proposed converter
- **WHEN** a policy proposes inserting a converter node between incompatible ports
- **THEN** the plan lists the converter node and both resulting connections before confirmation

### Requirement: Existing binding survives failed reconnection
An existing connection SHALL remain unchanged until a reconnection is accepted. A failed, cancelled, or prohibited detach or reconnect SHALL leave the old connection intact.

#### Scenario: Cancelled reconnect
- **WHEN** the user drags a connection endpoint toward a new port and presses Escape
- **THEN** the connection keeps its original endpoints and ID

### Requirement: Connection identity independent of presentation
A connection's identity SHALL be independent of its path, paint style, labels, and, for undirected connections, endpoint order. Restyling or rerouting SHALL NOT recreate the connection.

#### Scenario: Restyle keeps identity
- **WHEN** a connection's style is changed from solid to dashed and its route is edited
- **THEN** it keeps the same ID and endpoints and no remove/add pair appears in the patch

### Requirement: Connection validator and verdict cache
An app SHALL be able to supply an asynchronous validator for connection proposals: a function that receives the proposal, an opaque revision token and an abort signal and answers with a verdict. The policy contract SHALL stay synchronous: a wrapper policy SHALL answer `pending` while the verdict for a proposal is unknown and `accept` or `reject` once it is known, from a verdict cache keyed by the connection plan the base policy produced (endpoint ports in the policy's orientation and connection kind). Evaluating a proposal, checking whether a command is available and undoing an edit SHALL only read the cache and SHALL NOT start a validator request; a request SHALL start only from an explicit call by a tool or by the app. Each rejection SHALL be structured (code, message, affected entities). A reply that is not a well-formed verdict SHALL be treated as a validator failure. A verdict SHALL stay current while only changes elsewhere in the graph happen: only a change touching the proposal's ports or their nodes SHALL make it stale, and a verdict that arrives for a stale entry SHALL be discarded; if the tool that asked still wants that candidate it SHALL be requested once more, and a second discard SHALL settle as a rejection that names the staleness. Repeated evaluations of one key SHALL cause at most one validator call while the verdict is current. The library SHALL impose no timeout unless the app configures one. A validator that fails or exceeds the configured timeout SHALL yield a rejection with a distinct reason, not `accept` and not an endless pending state, and that rejection SHALL NOT outlive the gesture that asked: a new request for the same proposal SHALL call the validator again. The graph model SHALL own the cache, every view on the model SHALL share it, disposing a view SHALL abort only the requests no other view still wants, and a model reset SHALL abort every request in flight, clear the cache and ignore answers that arrive later. Evaluation SHALL stay deterministic for equal cache contents.

#### Scenario: One round trip per proposal
- **WHEN** the same two ports are evaluated 50 times during one drag and a tool requested a verdict once
- **THEN** the validator is called once, the outcome is `pending` until it answers, and `accept` or `reject` afterwards

#### Scenario: Evaluation never calls the validator
- **WHEN** a proposal with no verdict is evaluated, checked with `can`, or dry-run
- **THEN** the outcome is `pending` or unavailable for now and the validator is not called

#### Scenario: Same plan, same verdict
- **WHEN** a verdict was obtained for a reconnect that names a replaced connection, and the stored connection is later revalidated at commit
- **THEN** the commit finds the same verdict and does not ask the validator again

#### Scenario: Late verdict for a superseded candidate
- **WHEN** a verdict arrives for a key that is no longer the current candidate
- **THEN** it is stored under its own key only and the current candidate stays pending

#### Scenario: Change touching the proposal
- **WHEN** a node that holds one of the proposal's ports is moved or edited while its request is in flight
- **THEN** the late verdict is discarded, the proposal is requested once more, and a second discard settles as a rejection that names the staleness

#### Scenario: Unrelated change keeps the verdict
- **WHEN** a node that is neither endpoint of the proposal moves after its verdict arrived
- **THEN** the verdict is still current and the validator is not called again

#### Scenario: Validator failure
- **WHEN** the validator throws, rejects its promise, exceeds the timeout or answers with something that is not a verdict
- **THEN** the proposal evaluates to a rejection whose code names the failure while the requesting gesture runs

#### Scenario: Retry after a failure
- **WHEN** the user finishes that gesture and starts a new drag over the same ports
- **THEN** the failed entry is gone, the proposal is pending again and the validator is called once more

#### Scenario: Two views, one model
- **WHEN** two views on one model hover the same proposal and one of them is disposed while the request is in flight
- **THEN** the request is not aborted and the other view receives the verdict

#### Scenario: Reset during a request
- **WHEN** the model is reset while a request is in flight and the verdict arrives afterwards
- **THEN** the verdict is ignored and the cache is empty

### Requirement: Rejection delivery to the app
A structured rejection produced by a verdict, by the policy or by commit revalidation, during a pointer gesture or from a view command, SHALL be emitted as a `connection-rejected` event of the view with its code, message, affected entities and whether it came from a gesture or a command, so an app can show it in its own surface. The preview SHALL keep showing the reason at the target. Emitting SHALL NOT change the policy outcome or the model.

#### Scenario: App shows its own message
- **WHEN** a verdict rejects a dragged connection and the user releases on the target
- **THEN** one `connection-rejected` event carries the validator's code and message with source gesture, and the model is unchanged

### Requirement: Availability and results without a verdict
Checking whether a command that would create a connection is available SHALL report it unavailable for now, with the pending-validation reason, while its plan has no current verdict, and SHALL NOT start a validator request. A command that creates connections without a current verdict for each of them (connect, reconnect, paste, duplicate) SHALL return the unverified result, SHALL create nothing, and SHALL list the proposals that lack a verdict so the app can obtain them before repeating the command.

#### Scenario: Availability without a verdict
- **WHEN** a toolbar asks whether connecting two ports is available and the validator has not answered
- **THEN** the answer is unavailable for now with the pending-validation reason and the validator is not called

#### Scenario: Result lists what is missing
- **WHEN** a fragment with two connections is pasted without verdicts
- **THEN** the result is unverified, lists both proposals, and nothing is pasted

### Requirement: Refusal reasons in words
The default policy's rejection messages SHALL name a port by its label and the node it belongs to by its title, so the connect preview can show them to people. A port without a label SHALL fall back to its ID and a node without a title to its type. Rejection codes and the entity IDs SHALL be unchanged.

#### Scenario: Full input
- **WHEN** an output is dragged to the input labelled `in` of a node titled `Mixer` that already has its one connection
- **THEN** the rejection's message names `in` and `Mixer`, not their IDs, and its code is `capacity-exhausted`

#### Scenario: Direction mismatch
- **WHEN** an input labelled `a` of `Mixer` is dragged to an input labelled `in` of `Output`
- **THEN** the message names both ports and both nodes in words

### Requirement: Backend refusal code
The rejection codes SHALL include `backend-rejected` for a connection validator that refuses a connection for a reason of its own (usually the backend's answer). The connect preview SHALL show a `backend-rejected` target as incompatible, with the validator's message, not as unavailable.

#### Scenario: Validator refuses
- **WHEN** a validator answers a proposal with a `backend-rejected` rejection and the message "The plant refuses this link"
- **THEN** the target is shown as incompatible with that message, and releasing there emits one `connection-rejected` event carrying the code and message

### Requirement: The validator sees the replaced connection
When a proposal comes from a reconnect, the proposal a validator receives SHALL carry the ID of the connection it replaces, so a validator can leave that connection out of its duplicate and capacity checks as the policy does. A proposal that comes from a new connection SHALL carry none. The verdict cache SHALL keep the verdict of a reconnect apart from the verdict of a new connection between the same ports and kind, so one is never answered with the other. The commit-time check of a stored reconnect SHALL find the verdict that the gesture obtained and SHALL NOT ask the validator again.

#### Scenario: Dropping a wire end back on its own port
- **WHEN** the user drags the end of a connection back onto the port it came from, and the backend still holds that connection
- **THEN** the validator receives the proposal with the ID of that connection, can answer that the pair is not a duplicate of another connection, and the reconnect is accepted

#### Scenario: A new connection is not a reconnect
- **WHEN** the user draws a new connection between the same two ports while the first connection exists
- **THEN** the proposal carries no replaced connection, and the validator can reject it as a duplicate

#### Scenario: Two kinds of request, two verdicts
- **WHEN** a verdict is stored for a new connection between two ports, and a reconnect between the same ports and kind is then evaluated
- **THEN** the reconnect is pending until the validator answers it, and the stored verdict is not used for it

#### Scenario: Commit finds the gesture's verdict
- **WHEN** a reconnect with an accepted verdict is committed
- **THEN** the commit-time check finds that verdict and the validator is not called again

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
