# groups Specification

## Purpose

Defines flat visual groups: durable view data that organizes nodes without creating a nested
or executable graph. Optional collapse and hierarchical extensions are described but not
required for R1.

## Requirements

### Requirement: Flat visual groups
The library SHALL support flat visual groups with stable ID, title, explicit membership, a frame, style, lock state, pin state, selection, movement, and undoable group and ungroup operations. A group SHALL organize nodes visually only: it SHALL NOT change connections, ports, or what the graph means. Grouping nodes that already belong to other groups SHALL move them into the new group. Ungrouping, and deleting a selected group, SHALL remove only the group and SHALL leave its member nodes and their connections unchanged.

#### Scenario: Create a named group
- **WHEN** the user groups three selected nodes and names the group
- **THEN** a group with a new stable ID, the title, and exactly those three members exists, and one undo removes it

#### Scenario: Ungroup keeps nodes
- **WHEN** a group is ungrouped
- **THEN** the group is removed and all member nodes remain with their positions and connections

#### Scenario: Grouping nodes taken from another group
- **WHEN** two of the three members of group A and one free node are grouped
- **THEN** a new group holds those three nodes, group A keeps its remaining member, and one undo restores both groups as they were

#### Scenario: Delete a selected group
- **WHEN** a group is selected, none of its members is selected, and the user deletes the selection
- **THEN** the group is removed and its member nodes remain

### Requirement: Membership changes only by command or by a drop
Group membership SHALL change only through an explicit membership command or through the drop of a move gesture described in the rule for dropping to join and dragging out to leave. Membership SHALL NOT change because of how nodes come to lie after any other edit, such as a keyboard move, a paste, an undo, or a change pushed by the backend. Moving a group SHALL move each member node exactly once and update incident routes without duplicating connection edits.

#### Scenario: Dragging a node over a group
- **WHEN** a free node is dragged over a group's frame and the gesture is cancelled before release
- **THEN** the group's membership is unchanged; only a completed drop can add the node

#### Scenario: Node placed inside a frame without a drop
- **WHEN** a free node is moved with the arrow keys until it lies inside a group's frame
- **THEN** the group's membership is unchanged

#### Scenario: Move group
- **WHEN** a group with four members is moved
- **THEN** one command moves each member once and connections keep their IDs

#### Scenario: Explicit membership change
- **WHEN** the add-to-group command is applied to a node
- **THEN** the node becomes a member and the change is undoable

#### Scenario: Remove from group by command
- **WHEN** the remove-from-group command is applied to one member of a three-member group
- **THEN** the node is free, the group keeps two members, and the node's position is unchanged

### Requirement: Group collapse (SHOULD)
The library SHALL support collapsing and expanding a group with stable proxy endpoints for external connections. Collapse SHALL NOT alter logical endpoints, lose selection references, or claim to create a nested executable graph.

#### Scenario: Collapse and expand
- **WHEN** a group with two external connections is collapsed and then expanded
- **THEN** both connections reference their original port IDs throughout

### Requirement: Hierarchical groups (MAY)
Hierarchical groups or nested graph navigation MAY be provided through a separately specified extension. Imported documents with cyclic group ownership SHALL be rejected.

#### Scenario: Cyclic group metadata
- **WHEN** an imported snapshot declares group A inside group B and group B inside group A
- **THEN** the import is rejected with a structural error naming both groups

### Requirement: Groups are stored in the model document
A group SHALL be part of the model document, like a node or a connection, and not state of a view. Every change to a group or to membership SHALL be a patch with an inverse, submitted through the model adapter, so it is undoable, can be accepted or refused by an external authority, and is reported through the same change events as other edits. All views of one model SHALL show the same groups. A view SHALL keep only data derived from the document, such as frame geometry.

#### Scenario: Two views of one model
- **WHEN** two views show one model and a group is created through one of them
- **THEN** the other view shows the same group with the same ID, title and members

#### Scenario: Group edit refused by the authority
- **WHEN** an external authority refuses a submitted group creation
- **THEN** no group exists afterwards and the refusal is reported like any other rejected edit

#### Scenario: Headless grouping
- **WHEN** a program without any view groups two nodes through the model and then undoes
- **THEN** the group exists after the command and is gone after the undo

### Requirement: A node belongs to at most one group
A node SHALL belong to one group or to none. A group SHALL always have at least one member: an edit that removes the last member from a group, by removing it from the group or by deleting the node, SHALL remove the group in the same atomic edit, and one undo SHALL restore the group with its ID, title, lock state, pin state and style. A patch or imported document that would leave a group without members, or that names a group that does not exist as a node's group, SHALL be rejected with a structural error.

#### Scenario: Deleting every member
- **WHEN** both members of a group are deleted in one delete
- **THEN** the nodes and the group are removed in one patch, and one undo restores the nodes and the group with their original IDs

#### Scenario: Last member removed from its group
- **WHEN** the remove-from-group command is applied to the only member of a group
- **THEN** the node is free and the group no longer exists

#### Scenario: Patch that would empty a group
- **WHEN** a hand-written patch clears the group of the only member and does not remove the group
- **THEN** the patch is rejected with a structural error naming the group and nothing changes

### Requirement: Group frame derived from members
A group SHALL store no rectangle. Its frame SHALL be the smallest axis-aligned rectangle containing the body bounds of all its members, the label each member's geometry declares under its body, and the paths of the connections between two members, enlarged by the same configurable padding on all four sides. The title strip SHALL be a band of configurable height centred on the frame's top edge, half inside the frame and half outside; it SHALL NOT enlarge the frame. The frame SHALL follow its members whenever a member is moved, resized, rotated, added or removed, including while an uncommitted move is previewed. Frame geometry SHALL be computable without a browser.

#### Scenario: Frame follows a moved member
- **WHEN** one member of a group is moved 100 world units to the right and still overlaps the frame formed by the other members
- **THEN** the frame's right edge moves so the frame again contains that member plus padding

#### Scenario: Frame without a browser
- **WHEN** a headless program asks for the frame of a group of two nodes
- **THEN** it receives the rectangle containing both nodes' body bounds plus the padding on every side

#### Scenario: A wire between members stays inside
- **WHEN** a connection between two members bends beyond both members' bodies
- **THEN** the frame contains the whole path, plus the padding

#### Scenario: Equal padding on every side
- **WHEN** a group has one member and the padding is 16 world units
- **THEN** the frame's top, right, bottom and left edges each lie 16 world units from the member's body bounds

#### Scenario: A label under a member stays inside the frame
- **WHEN** a member is an image-symbol node whose title is drawn in a band under its body
- **THEN** the frame's bottom edge lies 16 world units below that band, so the frame does not touch the title

### Requirement: Group selection and movement
A group SHALL be selectable by a press on its title strip, its border or its empty interior, alone or together with nodes and connections, and a marquee SHALL select a group whose frame it covers under the marquee's containment or intersection mode. A press on the interior that hits a node, a port or a connection SHALL belong to that entity, and one with Shift or the primary modifier held SHALL start a marquee. Dragging a group SHALL move all its members by the same offset as one committed command and one history entry, with the same snapping as a node move; members that may not move SHALL be marked in the preview and SHALL stay in place. A pinned group follows the rules of the pin instead.

#### Scenario: Select by the title strip
- **WHEN** the user clicks a group's title strip
- **THEN** the group is selected and its members are not added to the selection

#### Scenario: Drag the frame
- **WHEN** the user drags a group of three nodes by its title strip by 40 world units
- **THEN** all three nodes move by that offset in one committed command and one undo moves them back

#### Scenario: Drag inside the frame
- **WHEN** the user drags from a blank spot inside an unpinned group's frame
- **THEN** the group moves and the view does not pan

#### Scenario: Marquee inside the frame
- **WHEN** the user holds Shift and drags from a blank spot inside a group's frame
- **THEN** a marquee starts and no node moves

### Requirement: Drop to join and drag out to leave
A moved node that belongs to no group and whose centre is inside a group's frame when the gesture ends SHALL join that group. A moved member whose centre is outside its group's frame SHALL leave the group only if the primary modifier (the Command key on Apple systems, Control elsewhere) is held when the gesture ends; without it the member SHALL keep its membership and the frame SHALL follow it. Both tests SHALL use the frames as they were when the gesture began, and a member that leaves MAY join another group in the same drop. When a centre is inside more than one frame the node SHALL join the group whose frame contains the pointer, and otherwise the group that comes first in document order. A group whose members are all moved by the gesture SHALL keep every member and SHALL gain none. A locked group SHALL accept no node and release none. Pressing or releasing the modifier during the drag SHALL update the preview of a leaving member at once: the affected frames SHALL be drawn as they will be after the drop, and a group about to gain a node SHALL be highlighted by more than color. The move and every membership change of one gesture SHALL be one committed edit and one history entry, and a cancelled gesture SHALL change nothing. A view option SHALL turn joining and leaving by drag off.

#### Scenario: Drop a free node on a group
- **WHEN** the user releases a free node with its centre inside a group's frame
- **THEN** the node is a member of that group, the frame contains it, and one undo returns the node to its old position outside the group

#### Scenario: Drag a member out
- **WHEN** the user holds the modifier and releases a member of a three-member group with its centre outside the frame as it was when the drag began
- **THEN** the node is free, the frame contains only the other two, and one undo restores both position and membership

#### Scenario: Move that still overlaps the frame
- **WHEN** the user drags a member far from its group without the modifier
- **THEN** it stays a member and the frame stretches to contain it

#### Scenario: Leave one group and join another
- **WHEN** the user holds the modifier and releases a member of one group with its centre inside a second group's frame
- **THEN** the node belongs to the second group and the whole drop is one history entry

#### Scenario: Preview while dragging over a group
- **WHEN** a free node is dragged over a group's frame
- **THEN** the frame is drawn enlarged around the node and highlighted, and the document is unchanged

#### Scenario: Preview of leaving
- **WHEN** a member is dragged clear of its frame and the modifier is pressed without moving the pointer
- **THEN** the frame is drawn without that member, releasing the key draws it with the member again, and the document is unchanged

#### Scenario: Escape during the drag
- **WHEN** the user presses Escape while dragging a free node over a group
- **THEN** the node returns to its place and no membership changes

#### Scenario: Drag membership turned off
- **WHEN** the option is off and a free node is dropped on a group
- **THEN** the node moves and the group's membership is unchanged

### Requirement: Group lock
A group SHALL have a lock state stored in the document, off for a new group. While a group is locked, a drag of any member SHALL move the whole group as one unit, a command that moves only some of its members SHALL be rejected with a reason naming the lock, and nodes SHALL NOT join or leave it by drag or by command. Renaming, ungrouping and unlocking SHALL stay available. The frame SHALL show a padlock icon at the right end of its title strip, on the frame's top edge, with a pointer target whose size is constant in screen pixels, drawn open or closed according to the state; a click on it SHALL toggle the lock as one undoable edit. A double-click on the frame SHALL NOT toggle the lock.

#### Scenario: Lock by the icon
- **WHEN** the user clicks the padlock icon of an unlocked group
- **THEN** the group is locked, the icon shows a closed padlock, and one undo unlocks it

#### Scenario: Drag a member of a locked group
- **WHEN** the user drags one member of a locked three-member group by 40 world units
- **THEN** all three members move by that offset in one committed command

#### Scenario: Drop on a locked group
- **WHEN** a free node is dropped on a locked group
- **THEN** the node moves and does not join the group

#### Scenario: Partial move by command
- **WHEN** a program submits a move of one member of a locked group
- **THEN** the command is rejected with a reason naming the lock and nothing moves

### Requirement: Group title is shown and editable
The frame SHALL draw the group's title on its top edge, in the title strip, shortened with an ellipsis when it does not fit. Double-clicking the title strip, or pressing F2 while exactly one group is selected, SHALL open a text editor in place over the title. Pressing Enter, moving focus out of the editor, or pressing the pointer anywhere outside it SHALL close the editor and commit the text as one rename and one history entry when it differs from the current title; Escape SHALL close the editor without a change. The editor SHALL draw no border or ring of its own; the text caret and the selected text SHALL show that it has focus. It SHALL keep graph shortcuts from running while it has focus. A title SHALL be limited in length, and a longer one SHALL be rejected with a reason. A view option SHALL turn the built-in editor off, in which case the same double-click and key SHALL raise an event an app can answer with its own editor.

#### Scenario: Rename in place
- **WHEN** the user double-clicks a group's title, types a new name and presses Enter
- **THEN** the group has the new title and one undo restores the old one

#### Scenario: Escape while renaming
- **WHEN** the user opens the title editor, types, and presses Escape
- **THEN** the title is unchanged and the history gains no entry

#### Scenario: Press on the canvas while renaming
- **WHEN** the user types a new name in the title editor and then starts dragging a node
- **THEN** the editor closes, the group has the new title, and the drag proceeds as usual

#### Scenario: Typing letters in the title editor
- **WHEN** the user types R, M or Delete in the title editor
- **THEN** the characters edit the text and no rotate, mirror or delete command runs

#### Scenario: Rename by command
- **WHEN** a headless program renames a group
- **THEN** the title changes and the edit is undoable

### Requirement: Group pin
A group SHALL have a pin state stored in the document, off for a new group and independent of the lock. The frame SHALL show a pin icon beside the padlock, with a pointer target whose size is constant in screen pixels, drawn differently for the two states; a click on it SHALL toggle the pin as one undoable edit. A pinned group SHALL NOT be moved by dragging it or by the keyboard move of a selection: a drag that starts on its title strip or border SHALL pan the view, and its interior SHALL behave as empty canvas. It SHALL stay selectable by its title strip or border and by a marquee. Its members SHALL stay free to move, join and leave unless the group is also locked, and the frame SHALL keep following them. A group that is both pinned and locked SHALL have none of its members moved by drag or by the keyboard. Commands submitted by a program SHALL NOT be restricted by the pin.

#### Scenario: Pin by the icon
- **WHEN** the user clicks the pin icon of a group
- **THEN** the group is pinned and one undo unpins it

#### Scenario: Drag a pinned group
- **WHEN** the user drags a pinned group by its title strip or from its interior
- **THEN** the view pans and no node moves

#### Scenario: Move a member of a pinned group
- **WHEN** the user drags one member of a pinned, unlocked group
- **THEN** the member moves and the frame follows it

#### Scenario: Pinned and locked
- **WHEN** the user drags a member of a group that is pinned and locked
- **THEN** no node moves
