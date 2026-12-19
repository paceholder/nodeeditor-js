## MODIFIED Requirements

### Requirement: Group frame derived from members
A group SHALL store no rectangle. Its frame SHALL be the smallest axis-aligned rectangle containing the body bounds of all its members and the paths of the connections between two members, enlarged by the same configurable padding on all four sides. The title strip SHALL be a band of configurable height centred on the frame's top edge, half inside the frame and half outside; it SHALL NOT enlarge the frame. The frame SHALL follow its members whenever a member is moved, resized, rotated, added or removed, including while an uncommitted move is previewed. Frame geometry SHALL be computable without a browser.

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
