# editing-operations Specification

## Purpose

Defines compound structural edits on selections: delete, duplicate, copy and paste of graph
fragments, and optional node replacement. Each is one atomic, policy-validated, undoable edit.

## Requirements

### Requirement: Replace node with port mapping (SHOULD)
The library SHALL support replacing a node's type with an explicit old-to-new port and member mapping, previewing retained, remapped, and disconnected connections before confirmation.

#### Scenario: Preview replacement
- **WHEN** the user requests replacement of a node with five connections by a type that lacks one matching port
- **THEN** the preview lists four retained or remapped connections and one connection to be removed before anything changes

### Requirement: Atomic delete
Deleting a selection SHALL remove the selected entities together with their required incident connections and reference effects as one atomic undoable operation. Locked or protected entities SHALL cause a documented rejection or an explicit allowed-subset plan, never hidden partial deletion.

#### Scenario: Delete with incident connections
- **WHEN** two selected nodes that have connections to each other and to an unselected neighbor are deleted
- **THEN** the nodes and all their incident connections are removed in one patch and one undo restores them with original IDs

#### Scenario: Protected entity in selection
- **WHEN** a selection containing a delete-protected node is deleted
- **THEN** the command either rejects with a capability reason or presents a subset plan that excludes the protected node, and nothing is removed until that plan is accepted

### Requirement: Duplicate and paste fragments
Duplicate and paste SHALL copy payloads, dynamic ports, internal connections, route constraints, and selected groups, allocating new IDs and remapping every internal reference consistently. The source fragment SHALL remain unchanged. A connection is internal when both of its endpoints belong to copied nodes, whether or not the connection itself was selected. Each paste or duplicate SHALL be one atomic edit with one history entry. A paste given an explicit world position, for example from a context menu, SHALL place the fragment's bounding-box centre at that position. Otherwise a paste SHALL place that centre at the pointer when the pointer is over the view. In the remaining cases, and for duplicate, the fragment SHALL be offset from its original position by a placement offset that grows with each repeated paste of the same fragment.

#### Scenario: Duplicate connected pair
- **WHEN** two nodes joined by one connection are duplicated
- **THEN** two new nodes and one new connection between the new nodes exist, all with new IDs, and the originals are unchanged

#### Scenario: Paste twice
- **WHEN** a copied fragment is pasted twice
- **THEN** each paste places the fragment at a placement offset and allocates fresh IDs each time

#### Scenario: Internal connection copied without being selected
- **WHEN** two connected nodes are selected without their connection and copied, then pasted
- **THEN** the pasted fragment contains the connection between the two new nodes

#### Scenario: Dynamic ports and payload copied
- **WHEN** a node whose ports were edited after creation is duplicated
- **THEN** the copy has the same ports in the same order with new port IDs, an equal payload, and its connections attach to the new port IDs

#### Scenario: Paste at the pointer
- **WHEN** a fragment is pasted while the pointer is over the view
- **THEN** the centre of the pasted fragment's bounding box is at the pointer's world position

#### Scenario: Paste without a pointer
- **WHEN** a fragment is pasted three times while the pointer is outside the view
- **THEN** the pastes are placed at the original position plus one, two and three placement offsets

#### Scenario: Paste at a given position
- **WHEN** a fragment is pasted with an explicit world position while the pointer is elsewhere over the view, for example from a touch long-press menu
- **THEN** the centre of the pasted fragment's bounding box is at the given position, not at the pointer

#### Scenario: Paste is one history entry
- **WHEN** a fragment of three nodes and two connections is pasted and then undone once
- **THEN** the paste added exactly one history entry and the undo removes all five entities

### Requirement: Clipboard fragments use the graph snapshot shape
Copied fragments SHALL be represented in the graph snapshot shape defined by the serialization capability, so the same validation applies to pasted fragments, imported documents, and snapshot-mode input.

#### Scenario: Fragment validated like a document
- **WHEN** a fragment with a connection to a port missing from the fragment is pasted
- **THEN** the paste is rejected by the snapshot validator with a dangling-endpoint error

### Requirement: Explicit external-reference handling on paste
When a pasted fragment contains connections or references to entities outside the fragment, paste SHALL handle each explicitly by excluding it, preserving it with app approval, or requesting resolution. Copying a view of a source SHALL NOT silently duplicate the source. Exclusion SHALL be the default. When the app approves preserving external connections, each one SHALL be re-created to the same outside endpoint when that endpoint still exists and the connection policy accepts it, and is otherwise excluded and reported with its reason.

#### Scenario: External connection excluded by default
- **WHEN** a node connected to an unselected neighbor is copied and pasted with default options
- **THEN** the pasted node has no connection to the neighbor and the paste result reports the excluded connection

#### Scenario: External connection preserved with app approval
- **WHEN** a node whose port is connected to a port of an unselected neighbor is duplicated with external connections approved for preservation, and the policy allows another connection on the neighbor's port
- **THEN** the copy's port is connected to the same neighbor port by a new connection, in the same history entry as the duplicate

#### Scenario: Preserved connection unavailable
- **WHEN** external connections are approved for preservation but the outside endpoint no longer exists in the target graph
- **THEN** the paste succeeds without that connection and reports it as excluded with a reason

### Requirement: Validated paste with fallback
Pasted and replaced fragments SHALL be validated against type availability, permissions, size limits, and connection policy before any change is applied. When system clipboard access is denied, an in-app fragment import and export path SHALL remain available. Clipboard text SHALL be treated as untrusted input: text without the library's fragment marker SHALL be ignored with a reason rather than parsed as a graph.

#### Scenario: Oversized fragment
- **WHEN** a fragment larger than the configured limit is pasted
- **THEN** the paste is rejected with a size error and the graph is unchanged

#### Scenario: Clipboard denied
- **WHEN** the browser denies clipboard read
- **THEN** the user can still export the fragment as text and import it through the in-app path

#### Scenario: Unregistered node type
- **WHEN** a fragment containing a node whose type is not registered in the target model is pasted
- **THEN** the paste is rejected with an unknown-type error naming the type, and the graph is unchanged

#### Scenario: Internal connection refused by policy
- **WHEN** a policy of the app forbids a connection that the fragment contains between two of its nodes
- **THEN** the paste is rejected with the policy's reason and the graph is unchanged

#### Scenario: Read-only model
- **WHEN** paste is requested on a read-only model
- **THEN** the paste command reports unavailable with the read-only reason and nothing changes

#### Scenario: Foreign clipboard text
- **WHEN** the system clipboard holds ordinary text and the user pastes into the editor
- **THEN** nothing is pasted, no error is thrown, and the command result explains that the clipboard holds no graph fragment

### Requirement: Cut as copy plus atomic delete
Cut SHALL copy the selection as a fragment and then delete it through the atomic delete. A cut SHALL add exactly one history entry, and one undo SHALL restore the removed entities with their original IDs. When the delete would be rejected, for example because a selected node is delete-protected, the cut SHALL be rejected as a whole and the clipboard SHALL stay unchanged.

#### Scenario: Cut is one history entry
- **WHEN** two connected nodes are selected and cut
- **THEN** both nodes and their incident connections are removed, the history gains exactly one entry, and the clipboard holds a fragment with both nodes and their internal connection

#### Scenario: Undo after cut
- **WHEN** a cut is followed by one undo
- **THEN** the removed nodes and connections are back with their original IDs, and the clipboard still holds the cut fragment

#### Scenario: Cut of a protected node
- **WHEN** the selection contains a delete-protected node and the user cuts
- **THEN** the cut is rejected with the capability reason, nothing is removed, and the clipboard keeps its previous content

### Requirement: Moving nodes looks only at their own connections
Planning a move of nodes shifts the route constraints (pinned segments) of connections whose two endpoint nodes both move. That planning SHALL visit only the connections attached to the moved nodes, and SHALL list the resulting updates in the model's connection order.

#### Scenario: Move in a large graph
- **WHEN** two connected nodes are moved in a graph with many other connections
- **THEN** the planner reads only the connections of the two moved nodes and shifts the pins of the one between them

### Requirement: Fragment external entries have exactly one inside end
A clipboard fragment lists, besides its own nodes and connections, `external` connections that had one end outside the copied nodes. Fragment validation SHALL reject an external entry unless exactly one of its two ends names a node of the fragment and that end's port belongs to that node in the fragment.

#### Scenario: Both ends inside
- **WHEN** a fragment's external entry connects two ports of nodes that are both in the fragment
- **THEN** the fragment is rejected with an error at that entry's path and nothing is pasted

#### Scenario: Inside end with a foreign port
- **WHEN** an external entry's inside end names a fragment node and a port of another fragment node
- **THEN** the fragment is rejected with `port-node-mismatch` at that entry's path

#### Scenario: Paste at an extreme position
- **WHEN** a paste would place a node outside the supported world range
- **THEN** planning reports the paste rejected with `out-of-range` and nothing is pasted
