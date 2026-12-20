# interaction Specification

## Purpose

Defines viewport navigation, selection, movement, connection gestures, gesture lifecycle,
input scoping, commands, and the keyboard shortcuts the view ships. Interaction tools are
explicit state machines that turn completed gestures into single commands.

## Requirements

### Requirement: Viewport navigation
The view SHALL provide pan, cursor-anchored zoom within configured limits, fit-all, fit-selection, reset view, and programmatic focus/reveal of an entity by ID. Fit commands on an empty graph or empty selection SHALL be safe no-ops.

#### Scenario: Cursor-anchored zoom
- **WHEN** the user zooms with the wheel while the pointer is over a node corner
- **THEN** that world point stays under the pointer after the zoom

#### Scenario: Zoom limits
- **WHEN** the user keeps zooming in past the configured maximum
- **THEN** the zoom stays at the maximum and the transform remains finite and invertible

#### Scenario: Fit on empty graph
- **WHEN** fit-all is invoked on a graph with no nodes
- **THEN** the viewport is unchanged and no error is raised

#### Scenario: Reveal entity
- **WHEN** a program requests reveal of a node outside the viewport
- **THEN** the viewport moves so the node is fully visible

### Requirement: Selection
The view SHALL support single, additive, and toggle selection, clear selection, and marquee selection with documented containment or intersection behavior. Nodes and connections SHALL be selectable together. A marquee SHALL replace the selection, with Shift or without; with the primary modifier it SHALL toggle what it selects, and with Shift and the primary modifier it SHALL only add.

#### Scenario: Additive selection
- **WHEN** the user clicks a node, then clicks a connection with the additive modifier
- **THEN** both the node and the connection are selected

#### Scenario: Marquee containment
- **WHEN** the user drags a marquee in containment mode that fully covers one node and partially covers another
- **THEN** only the fully covered node is selected

#### Scenario: Marquee mode follows the drag direction by default
- **WHEN** with the default options the user drags a marquee from left to right, then another from right to left, each fully covering one node and partially covering another
- **THEN** the first selects only the fully covered node, with a solid outline, and the second selects both, with a dashed outline

#### Scenario: Clear selection
- **WHEN** the user clicks empty canvas without modifiers
- **THEN** the selection becomes empty

#### Scenario: Shift marquee starts a new selection
- **WHEN** one node is selected and the user draws a marquee with Shift around another
- **THEN** only the other node is selected

#### Scenario: Shift and the primary modifier add
- **WHEN** the user draws a marquee with Shift and the primary modifier over a selected node and an unselected one
- **THEN** both are selected

### Requirement: Group movement with snapping
Moving selected nodes SHALL be one gesture preserving their relative positions, with optional grid snapping and a temporary snap-suppression modifier. Locked nodes SHALL follow their capability policy, and mixed selections SHALL show which nodes will not move.

#### Scenario: Multi-node drag keeps layout
- **WHEN** three selected nodes are dragged by 40 world units
- **THEN** all three move by the same offset in one committed command

#### Scenario: Snap suppression
- **WHEN** grid snapping is on and the user holds the suppression modifier while dragging
- **THEN** the node position is not snapped for that gesture

#### Scenario: Mixed locked selection
- **WHEN** a selection contains one locked and two unlocked nodes and is dragged
- **THEN** the preview marks the locked node as not moving and the commit moves only the permitted nodes

### Requirement: Connection gestures
The view SHALL support drag-to-connect and click-to-route with finish, backtrack of the last corner, cancel, and optional endpoint reconnection. Tool-specific right-click behavior SHALL NOT disable ordinary context menus outside that tool: outside such a tool a right-click raises the context-menu event, or the browser's own menu when the app registered no listener.

#### Scenario: Drag to connect
- **WHEN** the user drags from a port and releases on a compatible port
- **THEN** one connect command is submitted for that port pair

#### Scenario: Click-to-route with backtrack
- **WHEN** the user starts click-to-route, places three corners, backtracks once, and finishes on a compatible port
- **THEN** the submitted connection carries the first two corners as route constraints

#### Scenario: Context menu outside the tool
- **WHEN** no routing gesture is active and the user right-clicks a node
- **THEN** the view raises the context-menu event for that node when a listener is registered, and otherwise the browser's own context menu opens

### Requirement: Gesture lifecycle and cancellation
Each gesture SHALL use a documented drag threshold, pointer capture, and event ownership. Pointercancel, lost capture, Escape, window blur, hidden or unmounted view, and removal of a gesture endpoint SHALL cancel the gesture and discard its unsubmitted preview.

#### Scenario: Below threshold is a click
- **WHEN** the pointer moves less than the drag threshold between down and up on a node
- **THEN** the node is selected and no move command is submitted

#### Scenario: Lost capture
- **WHEN** pointer capture is lost during a node drag
- **THEN** the drag preview is discarded and the node remains at its committed position

#### Scenario: Endpoint removed during connect
- **WHEN** the source port of an in-progress connection gesture is removed by an external change
- **THEN** the gesture cancels and no connect command is submitted

### Requirement: Tools as explicit state machines
Every interaction tool SHALL be an explicit state machine with enumerated states and a pure transition function, so its behavior can be tested headlessly by feeding input events. A tool SHALL be in exactly one state at a time and SHALL return to idle after commit or cancel.

#### Scenario: Headless tool test
- **WHEN** a test feeds pointer down, moves beyond the threshold, and pointer up events to the move tool without a browser
- **THEN** the tool transitions idle → pressed → dragging → idle and emits exactly one move command

### Requirement: Input scoping
Shortcuts and wheel handling SHALL be scoped to the active editor. Typing targets SHALL receive their keys without triggering graph commands, platform modifiers SHALL be honored, and wheel events SHALL allow permitted page scrolling. A typing target is a text area, a select, editable content, or an input of a text-like type (text, search, email, url, tel, password, number, and the date and time types); a checkbox, radio button, range, colour input or button is not. A press on the canvas SHALL give the editor focus unless a typing target has it.

#### Scenario: Typing in an editor
- **WHEN** the user presses Delete inside a text field in a node editor overlay
- **THEN** the text is edited and no graph delete command runs

#### Scenario: IME composition
- **WHEN** an IME composition is in progress and the user presses Enter
- **THEN** the composition commits and no graph shortcut fires

#### Scenario: Two editors on a page
- **WHEN** two editors are mounted and the second has focus
- **THEN** shortcuts act only on the second editor

#### Scenario: Keys after a checkbox
- **WHEN** the user clicks a checkbox in the page, then presses on the canvas and then presses the undo shortcut
- **THEN** the editor has focus and the last edit is undone

### Requirement: Unified commands
Menus, shortcuts, toolbars, and programmatic callers SHALL invoke the same identifiable commands, each with an availability query that explains unavailability and with structured error results. An app menu SHALL be able to list the registered commands with their label keys, query each one's availability for the current selection, and run one, with the same patch and history behavior as its shortcut.

#### Scenario: Disabled command explains why
- **WHEN** the delete command's availability is queried for a selection containing only locked nodes
- **THEN** it reports unavailable with a reason naming the locked capability

#### Scenario: Same command from shortcut and API
- **WHEN** the same selection is deleted once via shortcut and once via the API on equal models
- **THEN** both produce identical patches

#### Scenario: Menu item runs a command
- **WHEN** an app menu opened from the context-menu event on a node runs the delete command, and the user then presses the undo shortcut
- **THEN** the node is deleted as one history entry exactly as with the Delete shortcut, and the undo restores it

#### Scenario: Paste here from a canvas menu
- **WHEN** an app menu opened on empty canvas runs the paste command with the event's world position
- **THEN** the fragment is pasted centred at that position as one history entry

### Requirement: One committed edit per gesture
A completed gesture SHALL produce one committed command and one history entry, not one per pointer move. Previews SHALL be rendered locally and SHALL NOT be submitted to the adapter.

#### Scenario: Long drag
- **WHEN** a node is dragged across 200 pointer move events and released
- **THEN** the adapter receives one move command and the history gains one entry

### Requirement: Auto-pan (SHOULD)
The view SHALL auto-pan when the pointer nears the viewport edge during moving or routing, with bounded speed, immediate stop on gesture end or cancel, and no movement after the gesture terminates. Auto-pan SHALL apply to node moves, connection drags, marquee selection and resize, SHALL keep the gesture's world point under the pointer so its preview follows, SHALL leave the gesture's single commit unchanged, and SHALL request no animation frame once it has stopped.

#### Scenario: Stop on release
- **WHEN** the user releases the pointer while auto-pan is active
- **THEN** the viewport stops moving in the same frame

#### Scenario: Node drag near the edge
- **WHEN** a node is dragged and the pointer is held still inside the right edge band
- **THEN** the viewport keeps panning so content beyond the right edge comes into view, and the dragged node's preview stays under the pointer

#### Scenario: Bounded speed
- **WHEN** a gesture's pointer is held far outside the view while pointer capture keeps the gesture alive
- **THEN** the viewport pans no faster than the configured maximum speed

#### Scenario: Auto-panned move is one history entry
- **WHEN** a node drag auto-pans for two seconds and is then released
- **THEN** one move command is committed with the final position and the history gains exactly one entry

#### Scenario: Cancel during auto-pan
- **WHEN** Escape is pressed while a marquee is auto-panning
- **THEN** panning stops at once, the marquee preview is discarded, and the viewport keeps the position it had reached

#### Scenario: No frames after stopping
- **WHEN** an auto-panned gesture ends and no other input or model change follows for 5 seconds
- **THEN** no animation frames are requested

#### Scenario: Auto-pan turned off
- **WHEN** the app sets the auto-pan option to off and a node is dragged into the edge band
- **THEN** the viewport does not move; with the default options auto-pan is on

#### Scenario: Pan gestures do not auto-pan
- **WHEN** the user pans by dragging empty canvas and the pointer reaches the edge band
- **THEN** no auto-pan happens

### Requirement: Resize handle
When exactly one node is selected and it may be resized, the view SHALL show one resize handle at the node's bottom-right corner as seen on screen, whatever its rotation and mirroring. Dragging it SHALL resize the node with the diagonally opposite screen corner fixed; Shift SHALL keep the aspect ratio. The handle SHALL have a fixed screen size and be picked geometrically, and a press on it SHALL resize, never connect. A completed resize SHALL be one command and one history entry.

#### Scenario: Corner drag keeps the opposite corner
- **WHEN** the handle of a selected, resizable 100-by-60 node is dragged by 40 world units right and 20 down and released
- **THEN** the node is 140 by 80, its top-left corner is where it was, and the history gains exactly one entry

#### Scenario: Shift keeps the aspect ratio
- **WHEN** the handle of a 100-by-50 node is dragged with Shift held
- **THEN** every preview and the committed size keep a width-to-height ratio of 2

#### Scenario: Handle on a rotated and mirrored node
- **WHEN** a non-square resizable node rotated by one quarter turn and mirrored is selected
- **THEN** the handle sits on the body corner that is lowest and rightmost on screen, dragging it right and down grows the node on screen to the right and down, and the screen top-left corner stays in place

#### Scenario: Clamped while dragging
- **WHEN** the handle is dragged so that the width would fall below the node's minimum
- **THEN** the preview stops at the minimum width, the opposite corner stays in place, and the committed size equals the minimum

#### Scenario: Grid snapping only when enabled
- **WHEN** the handle is dragged with no grid step configured
- **THEN** the size follows the pointer exactly; with a grid step configured the moving corner snaps to the grid unless the snap-suppression modifier is held

#### Scenario: Resize and connect are exclusive
- **WHEN** a port anchor lies on the corner under the handle of the selected node and the user presses there
- **THEN** a resize starts and no connection gesture starts; a press on any other part of that port's capture area starts a connection

#### Scenario: No handle for several nodes
- **WHEN** two resizable nodes are selected
- **THEN** no resize handle is shown and a press on a node's corner starts a move

#### Scenario: No handle without the capability
- **WHEN** the only selected node belongs to a type that did not opt in to resizing, or its resize capability is denied
- **THEN** no resize handle is shown

#### Scenario: Cancel a resize
- **WHEN** Escape is pressed or pointer capture is lost while the handle is being dragged
- **THEN** the preview is discarded, no command is submitted, and the node keeps its committed size and position

#### Scenario: Preview is not submitted
- **WHEN** the handle is dragged across 100 pointer move events and released
- **THEN** the adapter receives exactly one resize command

### Requirement: Context-menu event
The view SHALL raise a context-menu event that apps subscribe to on the view handle, and SHALL ship no menu. It SHALL fire for the platform context-menu gesture, a touch long-press, and the menu key or Shift+F10 while the editor has focus. It SHALL report the target (node, port, connection or canvas) by stable IDs with the ordered hit list, the selection, the invocation kind, the modifiers, and client, viewport and world positions.

#### Scenario: Right-click a port
- **WHEN** a listener is registered and the user right-clicks a port of an unselected node
- **THEN** one event reports target port with its node and port IDs, the hit list, and the client, viewport and world positions of the click

#### Scenario: Right-click empty canvas
- **WHEN** a listener is registered, one node is selected, and the user right-clicks empty canvas
- **THEN** the event reports target canvas, the selection is unchanged, and the world position can be used to create or paste there

#### Scenario: Keyboard menu key
- **WHEN** the editor has focus, a connection is the primary selection, and the user presses the menu key or Shift+F10
- **THEN** one event reports target connection with invocation keyboard, positioned at the connection's bounds and not at the pointer, and the selection is unchanged

### Requirement: Context-menu selection and browser menu
A pointer or touch invocation on an unselected entity SHALL first make it the selection (a port's node for a port); on a selected entity or empty canvas the selection SHALL stay unchanged. A keyboard invocation SHALL target the primary selected entity (or the canvas), keep the selection, and be placed at that entity or the view centre. The browser's menu SHALL be suppressed only while a listener is registered; without one the view SHALL change nothing.

#### Scenario: Right-click an unselected node
- **WHEN** a listener is registered, node A is selected, and the user right-clicks node B
- **THEN** B becomes the only selected node, the event reports target node B with selection [B], and the browser's own menu does not open

#### Scenario: Right-click inside a multi-selection
- **WHEN** a listener is registered, nodes A and B are selected, and the user right-clicks B
- **THEN** the selection stays [A, B] and the event reports target node B with that selection

#### Scenario: No listener keeps the browser menu
- **WHEN** no listener is registered and the user right-clicks a node
- **THEN** the browser's own context menu opens and the view's selection is unchanged

### Requirement: Context-menu scoping and gestures
Text fields, contentEditable, IME composition and content the app placed in the overlay SHALL NOT raise the event. A secondary-button press SHALL NOT start a tool. A press below its drag threshold when the menu is invoked SHALL be cancelled without commit or selection-on-release; during a drag past the threshold no event SHALL be raised. One invocation SHALL raise at most one event, even when the browser also reports it.

#### Scenario: Right press starts no gesture
- **WHEN** a listener is registered and the user presses the secondary button on a node and moves the pointer by 50 CSS pixels before releasing
- **THEN** no node moves, the view does not pan, and no history entry is added

#### Scenario: Ctrl+click on macOS
- **WHEN** a listener is registered on macOS and the user Ctrl+clicks a node
- **THEN** the press is cancelled, no selection-on-release or move follows, and one event is raised for that node

#### Scenario: Menu key in a text field
- **WHEN** the user presses Shift+F10 inside a text field of an overlay editor
- **THEN** no event is raised and the text field keeps the key

#### Scenario: Context menu on overlay content
- **WHEN** a listener is registered and the user right-clicks app content placed in the overlay
- **THEN** no event is raised and the browser default for that content applies

#### Scenario: No event during a drag
- **WHEN** a node drag has passed its threshold and the user right-clicks before releasing
- **THEN** no event is raised, the drag continues, and its release commits one move

### Requirement: Touch long-press
While a context-menu listener is registered, a touch that stays within the touch drag threshold for the long-press duration (default 500 ms, configurable, or turned off) SHALL raise the context-menu event and cancel its press. A touch that passes the threshold first SHALL pan, move or connect as before. A second touch SHALL cancel a pending long-press. No long-press timer SHALL run without a listener.

#### Scenario: Touch long-press
- **WHEN** a listener is registered and a touch rests on a node without moving beyond the touch drag threshold for the long-press duration
- **THEN** exactly one event with invocation touch is raised for that node, lifting the finger neither selects again nor moves anything, and a browser context-menu event for the same touch raises no second event

#### Scenario: Touch drag before the long-press
- **WHEN** a touch on empty canvas moves beyond the touch drag threshold before the long-press duration
- **THEN** the view pans as before and no context-menu event is raised for that touch

#### Scenario: Long-press turned off
- **WHEN** the long-press duration option is turned off and a touch rests on a node for two seconds
- **THEN** no event is raised and releasing selects the node as before

### Requirement: Connection-choice request
The release target SHALL be the first port in the existing deterministic candidate order that is compatible or requires a choice; the app SHALL never be asked which port. Only when the policy returns a choice with several alternatives for that target SHALL the view ask a chooser supplied by the app, and it SHALL ship no picker. The request SHALL carry the source, the target, its alternatives as keyed options in policy order, the release position, and a cancellation signal.

#### Scenario: Policy offers two connection kinds
- **WHEN** a chooser is installed, the policy returns two alternatives for a port pair, and the user releases a drag on that target port
- **THEN** the chooser receives two options with distinct keys for that port, in policy order, and nothing is committed while it is pending

#### Scenario: Overlapping ports are not a choice
- **WHEN** a chooser is installed and two compatible ports of overlapping nodes lie under the release point
- **THEN** the chooser is not called and one connect command is submitted to the first port in the existing candidate order

#### Scenario: Single valid target does not ask
- **WHEN** a chooser is installed and the release target is a compatible port whose policy accepts directly
- **THEN** one connect command is submitted and the chooser is not called

### Requirement: Pending choice resolution
While a choice is pending, the preview SHALL stay at the release point, only Escape among graph shortcuts SHALL run, and nothing SHALL be committed. Choosing an option SHALL submit one connect command, revalidated at commit. Declining, a failing chooser, an unknown key, Escape, a new press outside overlay content, disposal, a reset, or removal of the source or target port SHALL commit nothing, clear the preview, abort the signal, and ignore later answers.

#### Scenario: App picks an option
- **WHEN** a choice between two connection kinds is pending and the chooser resolves with the second option's key
- **THEN** one connection of the second kind is created as one history entry and the preview is cleared

#### Scenario: App declines
- **WHEN** the chooser resolves with no option
- **THEN** no command is submitted, the history is unchanged, and the preview is cleared

#### Scenario: Escape while choosing
- **WHEN** a choice is pending and the user presses Escape with focus in the editor or its overlay
- **THEN** the signal is aborted, nothing is committed, the preview is cleared, a later resolution from the chooser has no effect, and keyboard focus can return to the editor root

#### Scenario: Press elsewhere cancels
- **WHEN** a choice is pending and the user presses on the canvas outside overlay content
- **THEN** the choice is cancelled with nothing committed, and that press does not start a gesture

#### Scenario: Target removed while choosing
- **WHEN** a choice is pending and an external change removes the target port's node
- **THEN** the choice is cancelled, the signal is aborted, and nothing is committed

#### Scenario: Dispose while choosing
- **WHEN** the view is disposed while a choice is pending
- **THEN** the signal is aborted, nothing is committed, and no listener or timer remains

#### Scenario: Revalidated at commit
- **WHEN** a choice is pending, another edit fills the chosen target's last free slot, and the app then picks that option
- **THEN** the connect command is rejected with the exhausted-capacity reason and no connection is created

### Requirement: Release without a chooser
Without a chooser the view SHALL never pick among policy alternatives. Releasing on a target that requires a choice SHALL commit nothing, and the target SHALL show a choice-required cue that is not color alone. A target the policy accepts directly SHALL be connected as before.

#### Scenario: No chooser and a policy choice
- **WHEN** no chooser is installed and the user releases on a port whose policy returns alternatives
- **THEN** nothing is committed, and before release the target showed a choice-required cue that is not color alone

#### Scenario: No chooser and a direct accept
- **WHEN** no chooser is installed and the user releases on a port the policy accepts directly
- **THEN** one connect command is submitted for that port pair, as before

#### Scenario: Choice required not color-only
- **WHEN** a connection target requires a choice during a gesture
- **THEN** the target's callout says that there are several ways to connect, in words distinct from the compatible, incompatible and pending answers

### Requirement: Keyboard editing shortcuts
The view SHALL provide keyboard commands to focus or reveal entities, change selection, move selected nodes, delete, undo and redo, copy, cut, paste and duplicate, rotate and mirror selected nodes, and open context actions. A keyboard connection chooser is not required. The default keymap SHALL bind copy, cut, paste and duplicate to the platform's primary modifier with C, X, V and D, rotation to R (clockwise) and Shift+R (counter-clockwise), and mirroring to M (horizontal) and Shift+M (vertical), and each shortcut SHALL run the same command as the API. The menu key and Shift+F10 SHALL open context actions by raising the context-menu event for the selection.

#### Scenario: Arrow keys move selection
- **WHEN** two nodes are selected and the user presses an arrow key
- **THEN** both nodes move by the configured step as one committed command

#### Scenario: Undo shortcut
- **WHEN** the editor has focus and the user presses the platform undo shortcut
- **THEN** the last local history entry is undone

#### Scenario: Copy and paste shortcuts
- **WHEN** the editor has focus, two connected nodes are selected, and the user presses the platform copy shortcut and then the platform paste shortcut with the pointer over the view
- **THEN** a copy of both nodes and their connection appears centred at the pointer, it becomes the selection, and the history gains one entry

#### Scenario: Duplicate shortcut
- **WHEN** the editor has focus, one node is selected, and the user presses the platform duplicate shortcut
- **THEN** a copy of the node appears at one placement offset from it, the copy becomes the selection, and the browser's own action for that shortcut does not run

#### Scenario: Clipboard shortcut in a text field
- **WHEN** the user presses the platform copy shortcut inside a text field in a node editor overlay
- **THEN** the text field's own copy happens and no graph copy command runs

#### Scenario: Rotate shortcut
- **WHEN** the editor has focus, two nodes are selected, and the user presses R
- **THEN** each node turns a quarter turn clockwise about its own centre in one committed command, and Shift+R turns them back

#### Scenario: Mirror shortcuts
- **WHEN** the editor has focus, one node is selected, and the user presses M and then Shift+M
- **THEN** the node is mirrored horizontally and then vertically, each as one history entry

#### Scenario: Locked node in a rotated selection
- **WHEN** a selection of three nodes, one of which may not rotate, is rotated with R
- **THEN** the two permitted nodes rotate in one committed command and the locked node is unchanged; with only locked nodes the command reports unavailable with the capability reason

#### Scenario: Letter keys in a text field
- **WHEN** the user types R or M inside a text field in a node editor overlay
- **THEN** the letters are typed and no rotate or mirror command runs

#### Scenario: Context actions from the keyboard
- **WHEN** the editor has focus, one node is selected, a context-menu listener is registered, and the user presses Shift+F10
- **THEN** the context-menu event is raised for that node with invocation keyboard, and the browser's own menu does not open

### Requirement: Usable shipped controls
DOM controls shipped by the library (overlay editors, dialogs) SHALL have visible focus and no keyboard trap, and reject, pending, and error states SHALL NOT be conveyed by color alone. The library SHALL ship no context menu. Apps supply one through the context-menu hook, which leaves focus with the app while its menu is open, and keys pressed in an app menu in the overlay SHALL run no graph shortcut. Screen-reader parity for the graph canvas is a non-goal.

#### Scenario: Escape leaves a menu
- **WHEN** an app menu opened from the context-menu event has focus in the overlay and the user presses Escape
- **THEN** no graph shortcut runs, so the selection is unchanged, and the app can close its menu and return focus to the editor root

#### Scenario: Rejection not color-only
- **WHEN** a connection target is incompatible during a gesture
- **THEN** the target shows a non-color cue such as a glyph or text reason in addition to color

### Requirement: Hover event
The view SHALL raise a `"hover"` event through `view.on` when the entity under the pointer changes. The payload SHALL be plain data by stable IDs: the entity kind (node, port, connection), its IDs, and for a node or a port its screen rectangle in client coordinates (for a port, the bounding square of its capture circle), or a leave form when no entity is under the pointer. Detection SHALL reuse geometric picking and the spatial index, never pixel lookups. The event SHALL fire at most once per animation frame and only when the hovered entity changes. It SHALL NOT fire during a gesture (drag, marquee, pan, connection drag) and SHALL respect the level-of-detail rule that hides ports when zoomed out. A connection's hit member MAY be included when the picker already returns it. Delays (for example a one-second tooltip delay) and popover content stay in the app. The pointer moving over a control in overlay content, or over an overlay that keeps every press, SHALL NOT change the hover: it neither picks the entity beneath nor ends the current hover. Over the other parts of a `"controls"` overlay the hover SHALL follow the canvas beneath.

#### Scenario: Enter, move within, leave
- **WHEN** the pointer moves onto a node, moves within it, and then leaves it
- **THEN** exactly one enter event and one leave event are raised, none while moving within

#### Scenario: Node rectangle in the payload
- **WHEN** the pointer enters a node
- **THEN** the event carries the node's ID and its screen rectangle, so an app can place a popover without a second query

#### Scenario: Port rectangle in the payload
- **WHEN** the pointer enters a port
- **THEN** the event carries the node's and the port's IDs and the bounding square of the port's capture circle, centred on the anchor, so an app can place a popover at the port without a second query

#### Scenario: Overlay content does not change the hover
- **WHEN** a node is hovered and the pointer moves onto an overlay that keeps every press and sits over another node
- **THEN** the first node stays hovered, the other is not hovered, and no event is raised

#### Scenario: Node content hovers its node
- **WHEN** the pointer moves onto the padding of a `"controls"` overlay that sits over another node
- **THEN** that node becomes hovered

#### Scenario: Drag raises none
- **WHEN** the user drags a node across other nodes
- **THEN** no hover event is raised until the gesture ends, then one for the entity under the pointer

#### Scenario: Ports hidden when zoomed out
- **WHEN** the zoom is below the port-hiding threshold and the pointer is over a port anchor
- **THEN** the hover target is the node, not the port

#### Scenario: Burst of moves
- **WHEN** many pointer moves cross several nodes within one frame
- **THEN** at most one event is raised for that frame, for the final entity

### Requirement: Hover state
The view SHALL expose the current hover target as state (`view.hover`) and SHALL feed the default `isHovered` painting state from it, so painters can show hover styling without app wiring. Hover state SHALL NOT enter the model, patches, snapshots, or history.

#### Scenario: Default hovered styling input
- **WHEN** the pointer is over a node and a painter reads the hovered flag
- **THEN** the flag is true for that node only, and false after the pointer leaves

#### Scenario: Removed hovered entity
- **WHEN** the hovered node is deleted
- **THEN** the hover state clears and a leave event is raised

### Requirement: Pending target resolution
While the connect tool's candidate target is pending, the target SHALL show the pending state, distinct from compatible, incompatible and choice-required and not color alone, and the gesture SHALL stay responsive: the preview follows the pointer and cancellation works. A release on a pending target SHALL keep the preview at the release point and commit nothing until the verdict arrives; an accepted verdict SHALL then submit one connect command, revalidated at commit, and a rejected, failed or timed-out verdict SHALL commit nothing, clear the preview and deliver the rejection as a `connection-rejected` event. Escape, a new press outside overlay content, disposal, locking the view, and the cancellations of the rule that gestures react to changes of the entities they involve (a reset, or removal of the source or target port) SHALL cancel the wait, abort the validator request, ignore a later verdict for it, and commit nothing. A cancelled wait SHALL NOT delay the next gesture: a new press cancels the waiting gesture and then starts normally. Validation SHALL NOT make a submitted edit cancellable because nothing is submitted while waiting.

A connection alternative picked through the app's chooser SHALL be judged the same way: when it lacks a verdict, the target SHALL show pending and the choice SHALL wait, committing one connect when the verdict is accepted and delivering a `connection-rejected` event otherwise. The wait SHALL end with nothing committed, and its validator request SHALL be aborted, on every cancellation above, and, as for a gesture, when a node or port of the picked connection is removed or is changed by a change with origin `external`; the view SHALL then emit a `gesture-cancelled` event carrying the reason and the entity IDs. A change committed by the choice itself SHALL NOT cancel it.

#### Scenario: Picked alternative judged by the validator
- **WHEN** the app's chooser picks an alternative and the validator then accepts it
- **THEN** exactly one connect command of the picked kind is submitted; if the validator rejects it, nothing is committed and a `connection-rejected` event carries the reason; Escape during the wait commits nothing and aborts the request

#### Scenario: Picked alternative waiting while an involved entity changes
- **WHEN** the picked alternative waits for its verdict and an external change updates one of its nodes, or any change removes one of its ports
- **THEN** the wait is cancelled, the request is aborted, nothing is committed, a `gesture-cancelled` event names the reason and the entities, and a verdict that arrives later has no effect; a change of an unrelated node leaves the wait running

#### Scenario: Pending shown during drag
- **WHEN** the drag hovers a target whose verdict is unknown
- **THEN** the target shows the pending cue, a later accepted verdict changes it to compatible without the pointer moving, and pan and zoom stay usable

#### Scenario: Release on a pending target, then accepted
- **WHEN** the user releases on a pending target and the validator then accepts
- **THEN** exactly one connect command is submitted and the history gains one entry

#### Scenario: Release on a pending target, then rejected
- **WHEN** the user releases on a pending target and the validator then rejects
- **THEN** nothing is committed, the preview is cleared and a `connection-rejected` event carries the reason

#### Scenario: Escape while waiting
- **WHEN** a release is waiting for a verdict and the user presses Escape
- **THEN** the request is aborted, nothing is committed, and a later verdict has no effect

#### Scenario: New press while waiting
- **WHEN** a release is waiting and the user presses on another port
- **THEN** the waiting gesture is cancelled and a new connect gesture starts from the pressed port

#### Scenario: Target removed while waiting
- **WHEN** an external change removes the target port's node during the wait
- **THEN** the wait is cancelled, the request is aborted and nothing is committed

#### Scenario: Locked while waiting
- **WHEN** a release is waiting for a verdict and the view is locked
- **THEN** the wait is cancelled, the request is aborted, a `gesture-cancelled` event states the lock, and a verdict that arrives later has no effect

### Requirement: Gestures react to changes of the entities they involve
A tool SHALL be able to declare, for the state of a running gesture, the nodes, ports and connections the gesture reads or will write. When an entity so declared is removed, from any origin, the view SHALL cancel the gesture. When one is changed by a change with origin `external`, the view SHALL cancel it too. A change that does not touch the declared entities SHALL leave the gesture running, its preview unaffected. A change committed by the gesture itself SHALL NOT cancel it. A cancelled gesture SHALL submit nothing, and the view SHALL emit a `gesture-cancelled` event carrying the reason and the entity IDs, so an app can tell the user. A reset SHALL cancel every gesture.

#### Scenario: Unrelated change during a drag
- **WHEN** node A is being dragged and an external change renames node B
- **THEN** the drag continues and releasing it submits one move of A

#### Scenario: Dragged node removed
- **WHEN** node A is being dragged and a change from any origin removes A
- **THEN** the drag is cancelled, nothing is submitted, and a `gesture-cancelled` event names A and the removal

#### Scenario: Involved entity changed externally
- **WHEN** a resize of node A is in progress and an external change updates A's size
- **THEN** the resize is cancelled with a reason that names the external change

#### Scenario: Pan and marquee involve nothing
- **WHEN** a pan or a marquee is in progress and an external change removes a node
- **THEN** the gesture continues

### Requirement: Lost pointer release
Pointer input given to tools SHALL carry the set of buttons held. When a move of the mouse pointer that drives a gesture arrives without the button that started the gesture, the view SHALL cancel the gesture and commit nothing. A `contextmenu` event on the view SHALL cancel a gesture whose press has not yet moved past the drag threshold, whether or not a context-menu listener is registered.

#### Scenario: Control-click on macOS without a menu listener
- **WHEN** a Control-click on a node opens the browser's menu, the mouse-up is lost, and the mouse then moves with no button held
- **THEN** the press is cancelled, the node does not move, and the next click starts a new gesture

#### Scenario: Release lost during a drag
- **WHEN** a node is being dragged and a mouse move arrives that reports no button held
- **THEN** the drag is cancelled, the node stays at its committed position, and nothing is submitted

### Requirement: Gestures yield to any change of their entities
A gesture involves the nodes, ports and connections its tool declares for its state. When a committed change from any origin (local edit, undo, redo or external) removes or changes an involved entity, the view SHALL cancel the gesture, submit nothing for it, and emit `gesture-cancelled` with reason `entity-removed` for a removal, `external-change` for an external change, and `entity-changed` otherwise. The gesture's own commit SHALL NOT cancel it.

#### Scenario: Undo during a drag
- **WHEN** node A is being dragged and an undo moves A back to an earlier position
- **THEN** the drag is cancelled with reason `entity-changed`, nothing is submitted on release, and A keeps the position the undo gave it

#### Scenario: App edit during a resize
- **WHEN** node A is being resized and the app changes A's size with a local edit
- **THEN** the resize is cancelled and the app's size stays

### Requirement: Control-wheel zoom over the canvas
A wheel event with the Control key held, which is also how browsers report a trackpad pinch, SHALL zoom the view about the pointer in every wheel mode and SHALL always be consumed over the canvas, including at a zoom limit, so the browser never zooms the page instead.

#### Scenario: Pinch at the zoom limit
- **WHEN** the view is at its maximum zoom and the user pinches outward on a trackpad
- **THEN** the zoom stays at the maximum and the page is not zoomed

#### Scenario: Pinch in scroll-page mode on macOS
- **WHEN** the wheel mode lets plain wheels scroll the page and the user pinches on a macOS trackpad
- **THEN** the view zooms

### Requirement: Trackpad pan mode
The view SHALL offer a wheel mode in which a plain wheel or two-finger scroll pans the view by its horizontal and vertical deltas, and a pinch or a wheel with the platform's primary modifier zooms. The default wheel mode SHALL stay zoom on a plain wheel.

#### Scenario: Two-finger scroll
- **WHEN** the pan mode is chosen and the user scrolls diagonally with two fingers
- **THEN** the view pans in both directions and the zoom is unchanged

### Requirement: Touch pinch zoom
When a second touch goes down while one touch is down on the view, the view SHALL cancel the gesture in progress and zoom about the midpoint of the two touches by the ratio of their distances, and pan by the midpoint's movement, within the zoom limits, until either touch lifts.

#### Scenario: Spreading two fingers
- **WHEN** two touches on empty canvas move apart to twice their distance
- **THEN** the zoom doubles about their midpoint and no node moves

#### Scenario: Second finger during a node drag
- **WHEN** one touch is dragging a node and a second touch goes down
- **THEN** the drag is cancelled with nothing submitted and the two touches pinch-zoom

### Requirement: Shortcuts on non-Latin layouts
When the character a key produces is not an ASCII letter or digit, a shortcut SHALL match the physical key the event reports, so shortcuts work on non-Latin keyboard layouts. A key that produces an ASCII letter or digit SHALL match by that character.

#### Scenario: Undo on a Cyrillic layout
- **WHEN** the active layout is Cyrillic and the user presses the platform primary modifier with the physical Z key
- **THEN** the undo command runs

### Requirement: One step per held key
A key binding SHALL be able to declare that auto-repeated key presses do not run its command. The default bindings for nudge, rotate, mirror and duplicate SHALL so declare, so holding one of their keys runs the command once and adds one history entry.

#### Scenario: Holding an arrow key
- **WHEN** a node is selected and the user holds an arrow key until it repeats ten times
- **THEN** the node moves by one step and the history gains one entry

### Requirement: Accessible root
The view's root element SHALL have the role `application`, a role description, and an accessible name that the app can replace and that defaults to "Node editor". The canvases SHALL be hidden from assistive technology.

#### Scenario: Default name
- **WHEN** a view is mounted without a label
- **THEN** its root has the role `application` and the accessible name "Node editor"

#### Scenario: App label
- **WHEN** the app sets the root's accessible name to "Circuit diagram"
- **THEN** its root's accessible name is "Circuit diagram"

### Requirement: Tool contract on the advanced entry
The names needed only to write an interaction tool (the tool, transition, context, input and effect types, the slot factory and the built-in tool factories) SHALL be exported from the advanced view entry and not from the main view entry, and SHALL be documented as subject to change before version 1.0. The main view entry SHALL keep what mounting and configuring tools needs.

#### Scenario: Importing the tool contract
- **WHEN** an app imports the tool type from the main view entry
- **THEN** type checking fails, and importing it from the advanced entry succeeds

### Requirement: Group and ungroup shortcuts
The default keymap SHALL bind grouping to the platform's primary modifier with G and ungrouping to the primary modifier with Shift+G, and each SHALL run the same command as the API. Grouping SHALL put every selected node into one new group, select that group, and, when the built-in title editor is on, open it on the new group. Ungrouping SHALL remove every selected group and every group that has a selected node as a member, as one committed edit. With no node selected grouping SHALL report unavailable, and with no group affected ungrouping SHALL report unavailable. The browser's own action for these keys SHALL NOT run while the editor has focus, and neither shortcut SHALL run while a text field has focus. An auto-repeated key-down of a held key SHALL NOT run either command again.

#### Scenario: Group the selection
- **WHEN** the editor has focus, three nodes are selected, and the user presses the primary modifier with G
- **THEN** one group containing those three nodes exists and is selected, the history gains one entry, and the browser's own action for that shortcut does not run

#### Scenario: Ungroup from a member
- **WHEN** one member node of a group is selected and the user presses the primary modifier with Shift+G
- **THEN** the group is removed, its nodes remain, and one undo restores the group

#### Scenario: Nothing to group
- **WHEN** only a connection is selected and the user presses the primary modifier with G
- **THEN** no group is created and the command reports unavailable

#### Scenario: Shortcut in a text field
- **WHEN** the user presses the primary modifier with G inside a text field in an overlay
- **THEN** no group is created

### Requirement: Clipboard events follow the keymap
The browser's native copy, cut and paste events, from a key press or the browser's Edit menu, SHALL run the view's copy, cut or paste command only when the view's keymap binds at least one chord to that command. When no chord is bound to it, the event SHALL run no command, change nothing in the graph or the clipboard, and keep the browser's default action. With the default keymap every route SHALL behave as before.

#### Scenario: Unbound cut keeps the selection
- **WHEN** a view is mounted with a keymap that has no binding for the cut command, a node is selected, the root has focus, and the browser fires a native cut event
- **THEN** the node is still in the graph, the history gains no entry, the event's default action is not prevented, and the event's clipboard data is not written

#### Scenario: Unbound copy and paste run nothing
- **WHEN** a view is mounted with a keymap that has no bindings for the copy and paste commands, a node is selected, the root has focus, and the browser fires a native copy event and then a native paste event that carries fragment text
- **THEN** no fragment is written to the event's clipboard data, nothing is pasted, the history gains no entry, and neither event's default action is prevented

#### Scenario: The other clipboard commands stay
- **WHEN** a view is mounted with the default keymap minus only the cut binding, two nodes are selected, and the browser fires a native copy event and then a native paste event with the copied text
- **THEN** the copy writes the fragment and the paste adds a copy of both nodes as one history entry

#### Scenario: Default keymap unchanged
- **WHEN** a view is mounted with the default keymap, a node is selected, and the browser fires a native cut event
- **THEN** the node is removed as one history entry and its fragment is written to the event's clipboard data

#### Scenario: Command still runs from the API
- **WHEN** a view is mounted with a keymap that has no binding for the copy command and the app runs the copy command through the view's command API with a node selected
- **THEN** the command copies the node, because the keymap governs only keyboard and browser-menu input

### Requirement: Native clipboard bindings are only for copy, cut and paste
A keymap binding can be marked native, which means the key press is left to the browser so that it fires its copy, cut or paste event and the event runs the command. The mark SHALL take effect only on a binding for the copy, cut or paste command. On a binding for any other command it SHALL be ignored: the key press SHALL run that command directly, like any other binding.

#### Scenario: The native flag on another command is ignored
- **WHEN** a view is mounted with a keymap that binds a chord to the undo command and marks that binding as native, and the user presses that chord on the focused root
- **THEN** the key-down runs undo once and is default-prevented, and no clipboard command runs

### Requirement: Clipboard commands handled by the app
A command that an app registers under the ID of the built-in copy, cut, paste or duplicate command SHALL replace the built-in one for every route that runs that ID: its shortcut, the matching native clipboard event (with that event's arguments) and an app menu. When it runs, the library SHALL NOT encode a fragment, fill its clipboard buffer, write the system clipboard, report a paste, or change the model. Removing the replacement SHALL leave no command under that ID for the life of the view.

#### Scenario: Paste handed to the app
- **WHEN** the app replaces the paste command with one that only records its call, and the user presses the platform paste shortcut on the focused view, so the browser fires a native paste event with some text
- **THEN** the app's command runs once with that text, the graph and the history are unchanged, and the view reports no paste

#### Scenario: Duplicate handed to the app
- **WHEN** the app replaces the duplicate command with one that only records its call, a node is selected, and the user presses the platform duplicate shortcut
- **THEN** the app's command runs once, it can read the selected node from the view's selection, and no node is added

#### Scenario: Cut handed to the app deletes nothing
- **WHEN** the app replaces the cut command with one that only records its call, a node is selected, and the browser fires a native cut event
- **THEN** the app's command runs once with the event's text sink, the node is still in the graph, and the history gains no entry

#### Scenario: Menu runs the app's command
- **WHEN** the app replaces the paste command and an app menu runs the paste command with a world position
- **THEN** the app's command runs with that position and the library pastes nothing

#### Scenario: Removing a replacement does not restore the built-in
- **WHEN** the app replaces the paste command and later removes its replacement, and the browser fires a native paste event with fragment text on the focused root
- **THEN** no command runs under that ID, nothing is pasted, and the command API reports the paste command as unknown

#### Scenario: Replacement respects the view lock
- **WHEN** the app replaces the paste command without allowing it while locked, the view is locked, and the browser fires a native paste event on the focused root
- **THEN** the app's command does not run and the paste is refused with the view-locked reason

### Requirement: Pointer position in the command context
The context a view passes to a running command SHALL include the world position of the pointer while the pointer is over the view, the same point the built-in paste centres a fragment on, and SHALL leave it absent while the pointer is outside the view or the view has no pointer input. The field SHALL be optional, so a context built without it stays valid.

#### Scenario: Paste shortcut with the pointer over the view
- **WHEN** the app replaces the paste command, the pointer rests over the view at a known world position, and the user presses the platform paste shortcut
- **THEN** the app's command receives a context whose pointer position equals that world position

#### Scenario: Pointer outside the view
- **WHEN** the app replaces the duplicate command, the pointer has left the view, and the user presses the platform duplicate shortcut
- **THEN** the app's command receives a context without a pointer position

### Requirement: Snapping the node's corner
In `grid` mode with a grid step set, a node move SHALL snap the top-left of the dragged node's displayed bounds, the body box after rotation and mirroring, to the grid, and the other moved nodes SHALL follow by the same offset. The suppression modifier SHALL turn snapping off, and with no grid step or in any other mode nothing SHALL snap to the grid.

#### Scenario: Corner on the grid
- **WHEN** a grid step of 20 is set and a node 60 wide and 40 high is dragged and released near (103, 58)
- **THEN** the top-left of its displayed bounds is at (100, 60)

#### Scenario: Rotation does not shift the grid
- **WHEN** a node 60 wide and 20 high is rotated by one quarter turn and dragged
- **THEN** the top-left of its displayed bounds, now 20 wide and 60 high, lands on a grid point

#### Scenario: Others follow the anchor
- **WHEN** three nodes are selected and dragged
- **THEN** only the dragged node's displayed top-left is snapped and the other two move by the same offset

#### Scenario: Suppression and no grid
- **WHEN** the suppression modifier is held, or no grid step is set
- **THEN** the move is not snapped

### Requirement: Endpoint reconnection gesture
With the reconnect tool enabled, a connection SHALL be grabbable only in a grab zone at each end: a quarter of its drawn length, measured along the path, and at least 24 CSS pixels; where the two zones would overlap, each stops at the middle and the exact middle belongs to the target end. No selection SHALL be needed. While the pointer is within 12 CSS pixels of a grab zone, away from every port and node, the view SHALL show a grab point on the path at the point nearest the pointer and fade the path from that point to the end's port, leaving the cursor as it is; the cue SHALL be gone when the gesture ends or the pointer leaves. A press there with no modifier, dragged past the drag threshold, SHALL start a reconnect of the zone's end. A press outside both zones SHALL NOT start one. The connection SHALL stay unchanged in the document and be hidden from the view while a provisional path from the fixed end follows the pointer and snaps to the nearest candidate port in the deterministic candidate order. Candidate ports SHALL show the target states of a new connection, evaluated by the policy with the connection being moved passed as replaced, so occupancy and duplicate checks ignore it. Releasing on a compatible port SHALL submit one `reconnect` command that keeps the connection ID, giving one history entry. Parallel connections SHALL be reconnectable independently. A press below the drag threshold SHALL behave as a click on the connection. A press that route editing claims on a selected connection SHALL stay with route editing.

#### Scenario: Reconnect to a valid port
- **WHEN** the user drags a connection near its target end and releases on a compatible, free port of another node
- **THEN** one `reconnect` command is submitted, the connection keeps its ID, its target is the new port, and one undo restores the old target

#### Scenario: Press in the middle
- **WHEN** the user presses a long connection halfway along it
- **THEN** no cue was shown there, no reconnect starts, and the press acts on the connection as without the tool

#### Scenario: Short connection
- **WHEN** a quarter of a connection is shorter than 24 CSS pixels on screen
- **THEN** its grab zones are 24 CSS pixels long, or reach to the middle if the connection is shorter than twice that

#### Scenario: Port occupied only by the moved connection
- **WHEN** the user drags the end of a connection back to the port it came from, whose limit is one
- **THEN** the port is shown as compatible, and releasing there submits nothing and leaves no cue behind

#### Scenario: Reconnect to an invalid port
- **WHEN** the user releases on an incompatible port
- **THEN** nothing is committed, the original connection is shown again, before release the port showed the incompatible state with the rejection's message, and the `connection-rejected` event carries the rejection

#### Scenario: Parallel connections
- **WHEN** two parallel connections join the same port pair and the user reconnects one of them
- **THEN** only that connection changes and both keep their IDs

### Requirement: A full port starts no new connection
A port that holds as many connections as its attachment limit SHALL NOT start a new connection by a drag, whether or not the reconnect tool is enabled. With the tool enabled, a full port that holds exactly one connection SHALL start a reconnect of that connection's end at the port, with the same preview, release and cancellation rules, and a click without a drag SHALL select the port's node. A full port that holds several connections, or none, SHALL start no reconnect. A port with room SHALL start a new connection.

#### Scenario: Pull from a full port
- **WHEN** the tool is enabled and the user drags from a port with a limit of one that has a connection
- **THEN** that connection's end comes off the port and follows the pointer, and no second connection is drawn

#### Scenario: Full port with several connections
- **WHEN** a port with a limit of two holds two connections and the user presses it
- **THEN** neither a new connection nor a reconnect starts

#### Scenario: Port with room
- **WHEN** the user drags from a port that has not reached its limit
- **THEN** a new connection is drawn from it

### Requirement: Reconnect release and cancellation
Releasing on empty space SHALL cancel the reconnect and keep the connection (the default), or delete the connection when the option `onEmptyDrop` is `delete`; a delete SHALL be one history entry and subject to the delete capability. Escape, pointercancel, lost capture, window blur, a hidden or unmounted view, locking the view, a pointer move that arrives without the button that started the gesture, a context menu before the drag threshold and a second touch SHALL cancel it, and so SHALL any committed change, from any origin (local edit, undo, redo or external), that removes or changes an entity this gesture involves: the connection, its fixed end port and that port's node, and while a verdict is awaited also the target port and its node. The `gesture-cancelled` event SHALL name the reason (`entity-removed`, `external-change` or `entity-changed` for a change). The gesture's own commit SHALL NOT cancel it. A cancelled gesture SHALL discard the provisional path, show the connection again and submit nothing. A `reconnect` command rejected at commit SHALL leave the original connection unchanged and emit the rejection as a `connection-rejected` event. A policy choice outcome for the target SHALL commit nothing and show the choice-required cue. A connection that the capability model or the view lock forbids detaching SHALL show no cue and start no reconnect. The tool SHALL be off unless the app sets the option `reconnect` to an object; an empty object enables it with the defaults, and `reconnect: false` turns it off.

#### Scenario: Drop on empty space cancels
- **WHEN** the option is `cancel` and the user releases on empty space
- **THEN** no command is submitted and the connection keeps its original endpoints

#### Scenario: Drop on empty space deletes
- **WHEN** the option is `delete` and the user releases on empty space
- **THEN** the connection is deleted as one history entry and one undo restores it with its ID

#### Scenario: Escape during reconnect
- **WHEN** the user presses Escape while dragging an end
- **THEN** the provisional path is cleared, nothing is submitted, and the connection is shown with its original endpoints and ID

#### Scenario: Fixed end removed
- **WHEN** an external change removes the node holding the fixed end during the gesture
- **THEN** the gesture is cancelled with reason `entity-removed` and nothing is submitted

#### Scenario: Undo during a reconnect
- **WHEN** the user drags an end and an undo, run by the app while the drag lasts, changes the connection
- **THEN** the gesture is cancelled with reason `entity-changed`, nothing is submitted on release, and the connection keeps what the undo gave it

#### Scenario: Lost release
- **WHEN** the user drags an end and a mouse move arrives that reports no button held
- **THEN** the gesture is cancelled and the connection keeps its original endpoints

#### Scenario: Target filled before release
- **WHEN** another edit fills the chosen target's last free slot after the preview showed it compatible
- **THEN** the commit is rejected with code `capacity-exhausted` and the original connection is unchanged

#### Scenario: Off by default
- **WHEN** the app sets no `reconnect` option and the user drags a connection near its end
- **THEN** no cue is shown and no reconnect starts

#### Scenario: Detach not permitted
- **WHEN** the capability model forbids detaching the connection
- **THEN** no cue is shown over it and a drag near its end starts no reconnect

### Requirement: The connection being drawn takes the colour of its kind
While a connection is drawn by a connect gesture or moved by a reconnect gesture, the view SHALL paint its line with the colour that a finished connection of the same kind has, through the same per-kind theme values, whenever the kind is known: for a reconnect always, and for a new connection once the pointer is on a port for which the policy gives a plan. While the kind is not known, the line SHALL use the theme's general connection colour. A theme that has no value for the kind SHALL give the general colour in both cases. The line SHALL stay dashed while it is provisional.

#### Scenario: Reconnect keeps the colour
- **WHEN** the user pulls one end of a connection whose kind has its own colour
- **THEN** the provisional line has that colour from the first frame of the gesture and the finished connection keeps it

#### Scenario: New connection gets the colour on a candidate
- **WHEN** the user draws a connection from a port and moves the pointer onto a port that gives a plan of a kind with its own colour
- **THEN** the line has that kind's colour while the pointer is on that port and the general colour when it is on empty space

#### Scenario: No value for the kind
- **WHEN** the theme has no value for the kind
- **THEN** the provisional line and the finished connection both use the general connection colour

### Requirement: Interaction options in one place
A view SHALL take every setting for how it behaves under the pointer, such as snapping, reconnecting, marquee, wheel and pinch, auto-pan, long press and group dragging, in one mount option `interaction`, separate from the theme and from the keymap and clipboard settings. A setting left out SHALL have its documented default. The view SHALL return the settings in effect and SHALL accept changes at runtime, merged with earlier ones or replacing them, from the next input event on. Each view SHALL have its own settings.

#### Scenario: Given at mount
- **WHEN** a view is mounted with a grid step in `interaction` and nothing else
- **THEN** the view reports that grid step and the default of every other setting

#### Scenario: Two views of one model
- **WHEN** the settings of one of two views of the same model are changed
- **THEN** the other view keeps its own

### Requirement: Snapping mode
The view SHALL have one snapping mode at a time, set by the interaction option `snapMode` with the values `free` and `grid`; the default SHALL be `grid`. In `grid` mode, node moves, resize handles and the placement of an item dragged in from outside SHALL snap to the grid when a grid step is set and to nothing when it is not. In `free` mode none of them SHALL snap, whatever the grid step.

#### Scenario: Default mode keeps today's behaviour
- **WHEN** no snapping mode is given and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement snap to that grid, and with no grid step none of them snap

#### Scenario: Free mode follows the pointer
- **WHEN** the mode is `free` and a grid step of 20 is set
- **THEN** a node move, a resize and a dragged-in item's placement follow the pointer exactly

### Requirement: Snapping mode changes
Changing the snapping mode at runtime SHALL apply from the next input event and SHALL NOT cancel a gesture in progress. The mode SHALL NOT change keyboard nudging, which keeps stepping by the grid step when one is set.

#### Scenario: Nudging ignores the mode
- **WHEN** the mode is `free`, a grid step of 20 is set and the user nudges the selected node with an arrow key
- **THEN** the node moves by the grid step, as in `grid` mode

#### Scenario: Switching during a drag
- **WHEN** the mode changes from `grid` to `free` while a node is being dragged
- **THEN** the next preview and the committed position follow the pointer exactly, and the gesture is not cancelled

### Requirement: Alignment mode
The interaction option `snapMode` SHALL accept `alignment` besides `free` and `grid`. In `alignment` mode a pointer move of nodes SHALL level the moved node's ports with other nodes' ports as the rules below say, and SHALL NOT snap to the grid, whatever `gridStep` is. The suppression modifier SHALL turn alignment off for that gesture. Resizing, keyboard nudging and an item dragged in from outside SHALL NOT align.

#### Scenario: Alignment replaces the grid
- **WHEN** the mode is `alignment`, a grid step of 20 is set and a node is dragged with no port near
- **THEN** the node follows the pointer exactly

#### Scenario: Suppression
- **WHEN** the mode is `alignment` and the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly and no guide is shown

#### Scenario: Other gestures do not align
- **WHEN** the mode is `alignment` and a node is resized, nudged with an arrow key, or an item is dragged in from outside
- **THEN** none of them aligns to a port

### Requirement: Port levelling
While a node is moved in `alignment` mode, a moved port SHALL level with another node's port only on an axis both ports use: y for a horizontal outward normal, x for a vertical one, both for a port without an orientation. It SHALL level only within the level tolerance of the target's coordinate, about one port circle in screen pixels at the current zoom. Levelling SHALL NOT consult the connection policy.

#### Scenario: Horizontal ports share y
- **WHEN** a node's right-hand port is dragged to within the tolerance of the y of another node's left-hand port
- **THEN** the moved node's y is set so the two ports have the same y, and its x follows the pointer

#### Scenario: Vertical ports share x
- **WHEN** a node's bottom port is dragged to within the tolerance of the x of another node's top port
- **THEN** the moved node's x is set so the two ports have the same x, and its y follows the pointer

#### Scenario: A side port ignores a top port
- **WHEN** a node's right-hand port is dragged to within the tolerance of the y of another node's top port
- **THEN** nothing levels

#### Scenario: Incompatible ports still level
- **WHEN** the moved port and the nearby port would be refused by the connection policy
- **THEN** they level all the same

### Requirement: Level candidate choice
On each axis the nearest candidate port SHALL win, ties broken by port ID. A chosen candidate SHALL be kept while it stays within the level tolerance plus a hysteresis margin, so a small pointer jitter does not change the choice, unless another candidate within the tolerance is clearly nearer: less than 0.7 of the distance to the chosen one.

#### Scenario: Nearest candidate wins
- **WHEN** two ports of other nodes are both within the tolerance on the same axis
- **THEN** the node levels with the one nearer to the moved port, and with equal distances the one with the lower port ID

#### Scenario: The choice does not flicker
- **WHEN** the pointer jitters by less than the hysteresis margin around the tolerance of the chosen candidate
- **THEN** the node stays levelled with that candidate

#### Scenario: Approaching another port
- **WHEN** the node is dragged away from the chosen port toward another port on the same level and comes clearly nearer to it
- **THEN** the node levels with that port and the guide runs to it

### Requirement: Alignment reach and targets
Alignment candidates SHALL come from the scene's spatial index by a radius query around the moved node, with a reach of a configurable multiple of the moved node's size, never from a scan of all nodes. Ports of the moved nodes SHALL NOT be targets. Alignment SHALL be off at zooms where the theme hides ports. Its cost SHALL depend on the nodes within reach, not on the size of the graph.

#### Scenario: Beyond the reach
- **WHEN** a port of another node is level with the moved port but farther than the reach
- **THEN** the node does not level with it

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports at the same y and is moved
- **THEN** neither port is a target for the other

#### Scenario: Zoomed out
- **WHEN** the zoom is below the level where ports are hidden
- **THEN** a move does not align and shows no guide

#### Scenario: Cost independent of the graph size
- **WHEN** the same move is made in graphs of 1,000 and of 20,000 nodes with the same nodes within reach
- **THEN** the number of nodes examined is the same and the frame time does not grow with the graph

### Requirement: Alignment guides
While a node is levelled the view SHALL draw one guide line per axis through the aligned ports, in the interaction layer, in the colour of a theme token that has its own CSS custom property. A guide SHALL NOT enter the model, a patch, a snapshot or history, SHALL NOT appear in an image export, and SHALL be gone when the gesture ends or is cancelled.

#### Scenario: A guide while levelled
- **WHEN** a node is levelled with another node's port on the y axis
- **THEN** a horizontal guide is drawn through both ports in the guide colour

#### Scenario: No guide left behind
- **WHEN** the gesture ends, by release, Escape or lost capture
- **THEN** the guide is gone and the document is unchanged apart from the committed move

#### Scenario: Not in the export
- **WHEN** an image of the view is exported while a guide would be shown
- **THEN** the image has no guide

#### Scenario: Themed
- **WHEN** the page sets the guide's custom property
- **THEN** the guide uses that colour after the theme is read

### Requirement: Port snapping
With the option `portSnapping` on, a moved port within the snapping distance, a few CSS pixels, of another node's port SHALL make the node snap on both axes to the position where the two ports coincide. Port snapping SHALL work with every snapping mode, including `free`, and the suppression modifier SHALL turn it off for that gesture.

#### Scenario: Ports coincide
- **WHEN** a node's right-hand port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the node snaps so the two ports are at the same point

#### Scenario: Works without alignment
- **WHEN** the snapping mode is `free` and port snapping is on
- **THEN** a node dragged near a port snaps to it and a node dragged elsewhere follows the pointer exactly

#### Scenario: Suppressed
- **WHEN** the user holds the suppression modifier while dragging near a port
- **THEN** the node follows the pointer exactly

### Requirement: Port snapping targets
The option `minAngle` SHALL be the smallest angle, in degrees, between the orientations of two ports that may snap; its default is 45 and the value 0 lets every pair snap. The angle SHALL be the smaller of the two ways round, from 0 to 180, so 135 and -45 are 180 apart. A port without an orientation SHALL pair with any. The connection policy SHALL NOT be asked. The nearest allowed pair SHALL win, ties broken by port ID, and be kept within the snapping distance plus a hysteresis margin. Ports of the moved nodes SHALL NOT be targets. A `minAngle` that is not a finite number from 0 to 180 is programmer misuse and SHALL throw when the options are given.

#### Scenario: Any port is a target
- **WHEN** the nearest port is one the connection policy would refuse to connect
- **THEN** the node snaps to it all the same

#### Scenario: Same way by default
- **WHEN** a node's right-hand port is dragged onto another node's right-hand port
- **THEN** the node does not snap to it

#### Scenario: The set is changed
- **WHEN** the app sets `minAngle` to 0 and drags a right-hand port onto another right-hand port
- **THEN** the two ports snap together

#### Scenario: Angle out of range
- **WHEN** the app sets `minAngle` to 200, a negative number or a value that is not a finite number
- **THEN** setting the options throws and the options in force stay as they were

#### Scenario: Perpendicular ports
- **WHEN** a node's top port is dragged to within the snapping distance of another node's left-hand port
- **THEN** the two ports snap together

#### Scenario: Diagonal ports
- **WHEN** a port oriented at 45 degrees is dragged onto ports oriented at 45, 90 and 225 degrees in turn
- **THEN** it does not snap to the first, which is 0 degrees away, and snaps to the second and the third, which are 45 and 180 degrees away

#### Scenario: Orientations are normalized
- **WHEN** a port is oriented at -45 degrees and another at 135
- **THEN** they are 180 degrees apart and may snap

#### Scenario: Nearest pair wins
- **WHEN** two ports of other nodes are within the snapping distance at different distances
- **THEN** the node snaps to the nearer, and with equal distances to the one with the lower port ID

#### Scenario: Own ports are not targets
- **WHEN** a node has two ports and is moved
- **THEN** neither is a target for the other

### Requirement: Several coinciding pairs
When the node snaps and more than one of its ports coincides with a port of another node, because the geometry of the two nodes matches, each such pair SHALL be shown as coinciding, by an outline around the two ports. The outline SHALL have the shape of the larger port and SHALL stay a few CSS pixels outside both at every zoom. The nearest pair SHALL decide the position, and the other pairs coincide only when their geometry allows it.

#### Scenario: Two ports match two ports
- **WHEN** a node has two ports with the same spacing as two ports of another node and is dragged so one pair is within the snapping distance
- **THEN** the node snaps and both pairs coincide, and both are shown as coinciding

#### Scenario: Only one pair fits
- **WHEN** only one of two ports can coincide at the snapped position
- **THEN** that pair is shown as coinciding and the other is not

#### Scenario: Outline of a port with its own shape
- **WHEN** a port is snapped to a port whose type is square and larger than the theme's ports, at any zoom
- **THEN** the outline is a square a few CSS pixels outside that port

#### Scenario: The moved port is the larger one
- **WHEN** a port with a large square shape is snapped onto a small round one
- **THEN** the outline is a square around the large port

### Requirement: Snapping priority
Where port snapping captures a node it SHALL decide the node's position; elsewhere in the same gesture the snapping mode SHALL decide it, alignment before the grid. Leaving the port snapping zone SHALL return the node to the position the mode gives. No behaviour SHALL require another to be on.

#### Scenario: Zone over alignment
- **WHEN** alignment and port snapping are both on and a node is dragged into the port snapping zone
- **THEN** the node coincides with the port and no alignment guide is shown for that port

#### Scenario: Back to alignment
- **WHEN** the node is then dragged out of the zone but within alignment reach
- **THEN** it is levelled by alignment again

#### Scenario: Grid outside both
- **WHEN** the mode is `grid`, port snapping is on and the node is far from any port
- **THEN** the node snaps to the grid

### Requirement: Alignment in group moves
In a move of several nodes the ports of every moved node SHALL be candidates for levelling, and the levelling offset SHALL apply to all of them so their relative positions are kept. Selected nodes that a capability keeps in place SHALL NOT move and their ports SHALL NOT level.

#### Scenario: One offset for the group
- **WHEN** two selected nodes are dragged and a port of one levels with a target
- **THEN** both move by the same levelled offset

#### Scenario: Locked node stays
- **WHEN** a selection with one locked node is dragged and a port of the locked node is level with a target
- **THEN** the locked node does not move and does not take part

### Requirement: A grab point like a port on a wire that can be pulled off
While the grab cue of a connection is shown, the view SHALL draw one solid point in the shape, size and colour of the port of the end that would come loose, on the wire nearest the pointer, never smaller than the wire is wide, and SHALL fade the wire from there up to the edge of that port. The point SHALL be drawn solid whatever the wire's line style is, and it SHALL go away with the cue when the gesture ends or the pointer leaves.

#### Scenario: Point follows the pointer
- **WHEN** the pointer moves along a connection inside a grab zone
- **THEN** the point stays on the wire nearest the pointer, the wire is solid up to it and faded between it and the port, right up to the port's edge and over a selected wire's outline, with the port itself not dimmed

#### Scenario: Taken from a distance
- **WHEN** the pointer is 9 CSS pixels from a connection inside a grab zone
- **THEN** the cue is shown, and a drag from there pulls that end off

#### Scenario: Cue gone
- **WHEN** the gesture starts or the pointer leaves the zone
- **THEN** the point is gone with the rest of the cue

### Requirement: Smooth zoom and fit
The zoom in, zoom out and fit commands SHALL accept a smooth option. With it, the view SHALL ease the viewport (zoom and pan together) towards the target over a short time instead of jumping: zoom commands zoom about the centre of the view, and a further zoom press during the movement SHALL add one more step to the same target; fit eases to the viewport that shows all nodes; the movement SHALL stop at the zoom limits, and any pan, wheel zoom, other fit or viewport change by the person or the app SHALL cancel it. When the person prefers reduced motion, the view SHALL ignore the option and zoom in one step. Without the option the commands SHALL behave as before. The zoom commands SHALL keep working while the view is locked.

#### Scenario: Repeated presses add up
- **WHEN** zoom in with the smooth option runs twice within the time of one movement
- **THEN** the zoom ends two steps above where it started, without stopping in between

#### Scenario: Limits
- **WHEN** a smooth zoom in is under way and the target would pass the maximum zoom
- **THEN** the zoom stops at the maximum

#### Scenario: The person takes over
- **WHEN** the person pans or turns the wheel during a smooth zoom
- **THEN** the smooth zoom stops and the viewport follows the person

#### Scenario: Fit eases
- **WHEN** fit runs with the smooth option and nodes lie outside the visible area
- **THEN** zoom and pan change together over several frames and end on the viewport that shows all nodes

#### Scenario: Reduced motion
- **WHEN** the person prefers reduced motion and zoom in runs with the smooth option
- **THEN** the viewport changes by one step at once

### Requirement: A dragged wire end shows a point
While a connect gesture draws a new connection or a reconnect gesture moves one end of a connection, the view SHALL draw one solid point at the loose end, the same point the grab cue draws on a wire. It SHALL have the shape, size and colour of the port the end was pulled off, or of the port a new connection starts from. The point SHALL go away when the gesture ends.

#### Scenario: Drawing a connection
- **WHEN** the user drags a new connection from a port over empty canvas
- **THEN** a solid port-shaped point is drawn at the pointer end of the provisional line

#### Scenario: Gesture ends
- **WHEN** the gesture is committed or cancelled
- **THEN** the point is gone

#### Scenario: A square port
- **WHEN** a connection is drawn from a port whose type is square and green
- **THEN** the point at the loose end is a green square of that port's size

### Requirement: The connection being drawn takes its direction on an accepting port
While a connect gesture runs, the provisional connection SHALL have no direction and no decorations over empty canvas. Once the pointer is on a port for which the connection policy gives a plan, the provisional connection SHALL take the direction and decorations a finished connection between the two ports would have. A reconnect gesture SHALL keep the connection's direction from its first frame.

#### Scenario: Arrow appears on a target
- **WHEN** the user draws a connection whose finished form would have an arrow at its head and moves the pointer from empty canvas onto a port that gives a plan
- **THEN** the provisional line has no arrow over empty canvas and has the arrow at its head while the pointer is on that port

### Requirement: Nearby ports answer while a wire is dragged
While a connection is drawn, the view SHALL check the ports near the pointer against the local connection rules and SHALL show the result on them. The check SHALL:
- cover only ports within 80 screen pixels of the pointer, and at most the nearest 32 of them;
- reuse a port's result for the rest of the gesture.

The ports SHALL show the result as follows:
- ports that fail are faded;
- the nearest passing port grows with closeness within 40 screen pixels, up to 1.8 times its size;
- the wire's loose end turns from pointing back at the source towards that port's own direction by the same closeness, so the wire does not jump when its end reaches the port.

The backend SHALL be asked only about the port under the pointer. While its answer is pending, the callout at that port SHALL say it is being checked. Nothing SHALL be drawn for ports where ports are hidden by the detail level.

#### Scenario: Bounded work
- **WHEN** a wire is dragged across a graph of 10,000 nodes
- **THEN** each pointer move checks at most 32 ports, and a port checked once in the gesture is not checked again

#### Scenario: Passing and failing ports
- **WHEN** the pointer is 20 pixels from a compatible port and 50 pixels from an incompatible one
- **THEN** the compatible port is drawn larger than its size, the wire's loose end has turned part way towards that port's direction, and the incompatible one is faded

#### Scenario: Pending backend answer
- **WHEN** the pointer is over a port whose backend answer has not arrived
- **THEN** a callout at the port says "Checking…"

### Requirement: The port under a dragged wire carries one answer
The port a dragged wire's end is on SHALL answer with its growth, and, when it rejects the wire, with an outline in the error colour; anything more is said in the callout. It SHALL show no badge, icon, halo or ring, and no point at the wire's loose end.

#### Scenario: Wire on an accepting port
- **WHEN** the end of a dragged wire is on a port the rules accept
- **THEN** that port is grown, with nothing around it, no callout and no point at the wire's end

### Requirement: A port's pointer target is 24 pixels across
A press, hover or drop SHALL find a port within 12 screen pixels of its anchor when its geometry chooses no other capture radius, unless a node drawn above the port's node covers the anchor.

#### Scenario: Near miss
- **WHEN** the user presses 10 screen pixels from a port's anchor on empty canvas
- **THEN** the press starts a connection from that port

#### Scenario: Beyond the target
- **WHEN** the user presses 13 screen pixels from the anchor on empty canvas
- **THEN** no connection starts
