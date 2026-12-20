# react-integration Specification

## Purpose

Defines the React entry point: a provider, a mounting component, and hooks that let React
application shells (palettes, inspectors, toolbars) work with the editor, plus the later
capability of React content inside nodes. React is never required by core or the plain view.

## Requirements

### Requirement: Provider, mount component, and hooks
The react entry point SHALL provide a mounting component, a provider, and hooks for instance access, selection, viewport, command availability (also as a single hook that returns availability, the reason and a run function), history state, hover, and entity-level subscriptions by node or connection ID, so inspectors and palettes can be built as ordinary React components. The mounting component SHALL create exactly one view on mount and dispose it on unmount; options with a runtime setter, including the view lock, SHALL update without remounting, and other option changes SHALL remount cleanly. The theme and interaction-option props SHALL describe the whole value, so a dropped key returns to its default. Every mount option SHALL be classified explicitly, so a new option cannot be added without deciding whether a change updates, remounts or is ignored. The component SHALL report lock changes made inside the editor to the app through a callback, SHALL give the app the view handle when one is mounted, and SHALL accept child components that read the editor it renders, so controls and overlays work without a separate provider. An editor that unmounts SHALL clear the shared view slot only when the slot is its own. Hook snapshots SHALL be referentially stable while their value is unchanged.

#### Scenario: Inspector follows selection
- **WHEN** an inspector component uses the selection hook and the user selects a node
- **THEN** the inspector re-renders with that node's ID and the kind of the primary selection, without any encoded key

#### Scenario: Command availability hook
- **WHEN** a toolbar button uses the command availability hook for delete and the selection becomes empty
- **THEN** the hook reports delete as unavailable with its reason

#### Scenario: Availability follows the view lock
- **WHEN** a toolbar button uses the command hook for delete with a node selected and the view is then locked
- **THEN** the button becomes unavailable with the lock reason, and available again when the view is unlocked

#### Scenario: History hook
- **WHEN** a toolbar uses the history hook and an edit is committed, then undone
- **THEN** it reports the undo label with undo enabled after the edit, and redo enabled with the redo label after the undo

#### Scenario: Theme update without remount
- **WHEN** the theme prop changes while the editor is mounted
- **THEN** the view is repainted with the new theme and the same view instance stays mounted

#### Scenario: Lock prop after mount
- **WHEN** the lock prop changes from false to true on a mounted editor
- **THEN** the same view instance becomes locked without a remount

#### Scenario: Lock owned by the view
- **WHEN** the editor has no lock prop and the lock changes through the lock button or the view's API, and the view is later remounted
- **THEN** every change reaches the app's lock callback, and the new view starts in the same state

#### Scenario: Lock controlled by the prop
- **WHEN** the editor has a lock prop and the lock button is pressed or the view's API asks for a different state
- **THEN** the app's lock callback receives the requested state as an attempt and the view stays at the prop until the app passes a new value, which locks or unlocks it without a second callback

#### Scenario: Initial and inline options
- **WHEN** an initial-viewport or initial-fit prop changes, or the zoom limits are passed as a new object with the same values, on a mounted editor
- **THEN** the view is not remounted; changed zoom limits update the live view

#### Scenario: Remount storm warning
- **WHEN** a remount option is rebuilt on every render during development
- **THEN** the component warns once that it remounts repeatedly

#### Scenario: Theme prop describes the whole theme
- **WHEN** a theme prop with a colour override changes to one without it, or is removed
- **THEN** the same view returns to the default for that value, and no earlier override remains

#### Scenario: Children without a provider
- **WHEN** the controls panel and an anchored overlay are passed as children of the mount component with no provider above it
- **THEN** both render for that editor

#### Scenario: Older editor unmounts
- **WHEN** two editors share a provider and the one that mounted first unmounts
- **THEN** the hooks still report the remaining editor's view

#### Scenario: Remount on a non-settable option
- **WHEN** the geometry registry prop changes identity
- **THEN** the old view is disposed and a new one is mounted, and the old view leaves no listener behind

### Requirement: React is a peer dependency
React and ReactDOM SHALL be peer dependencies. Neither the core entry point nor the non-React view entry point SHALL import React.

#### Scenario: Plain view without React installed
- **WHEN** a project without React installed imports the core and view entry points
- **THEN** both import and mount successfully

### Requirement: React content inside nodes
The view SHALL support React custom-node content with normal context, event, form, and portal behavior, with content size changes updating geometry through a bounded measurement path. This SHALL be delivered after the symbol renderer meets its performance budgets; earlier slices reserve the DOM overlay slot only.

#### Scenario: Form inside a node
- **WHEN** a node type registers React body content containing a text input and the user types in it
- **THEN** the input receives the text with normal React context available and no graph shortcut fires

#### Scenario: Content resize
- **WHEN** React node content grows taller
- **THEN** the node geometry and incident routes update after measurement without a per-frame measurement loop

### Requirement: Subscription granularity
The React integration SHALL NOT commit React state updates for every raw pointer sample and SHALL NOT re-render every subscribed component on an unrelated selection or status change. Subscription granularity SHALL be documented.

#### Scenario: Drag does not re-render inspector
- **WHEN** a node is dragged and an inspector is subscribed to a different node
- **THEN** the inspector does not re-render during the drag

#### Scenario: Entity-level subscription
- **WHEN** one node's status changes in a graph with 1k nodes
- **THEN** only components subscribed to that node re-render

### Requirement: Strict Mode and remount safety
The React integration SHALL survive development Strict Mode setup, cleanup, and re-setup, prop updates, renderer remounts, and repeated disposal without duplicate listeners, duplicate commands, or stuck gestures.

#### Scenario: Strict Mode double effect
- **WHEN** the editor component mounts under React Strict Mode
- **THEN** exactly one set of input listeners is active after mount

### Requirement: Server rendering safety
The react and view entry points SHALL be importable during server rendering without accessing browser globals. Server output MAY be an inert container; interactivity SHALL begin on mount in the browser.

#### Scenario: Import in Node
- **WHEN** the react entry point is imported and rendered to a string in Node
- **THEN** no browser global is accessed and an inert container is produced

### Requirement: Focus stability
Focused React content SHALL stay mounted and focused across unrelated graph refreshes. If the edited entity disappears, its editor SHALL close and announce the reason instead of committing to a stale ID.

#### Scenario: Unrelated update keeps focus
- **WHEN** a user is typing in a node editor and another node is moved by an external change
- **THEN** the editor keeps focus and its unsaved text

#### Scenario: Edited entity removed
- **WHEN** the node being edited is deleted by an external change
- **THEN** the editor closes, reports that the node was removed, and submits nothing

### Requirement: Anchored node overlay
The react entry point SHALL provide a component or hook that portals React children into one overlay slot anchored to one node, using the placement options of the overlay placement rule. It SHALL attach on mount, detach on unmount, hide while the node is absent from the model, and call an optional callback when the node is removed from the model being shown; unmounting the editor or replacing its model SHALL NOT count as a removal. React context from the app SHALL be available inside the content. It is intended for a handful of nodes at a time; the integration SHALL NOT mount React content per node for the whole graph (the React content inside nodes rule is separate).

#### Scenario: Context inside the overlay
- **WHEN** the anchored overlay renders a component that reads an app context value
- **THEN** it receives the value provided above the editor in the app's tree

#### Scenario: Text field keeps its keys
- **WHEN** the overlay holds a text field with focus, a node is selected, and the user presses Delete or a letter bound to a graph command
- **THEN** the text field receives the key and no graph command runs

#### Scenario: Overlay follows the node
- **WHEN** the anchored node is moved, or the view is panned or zoomed
- **THEN** the overlay content stays at the node's placement point

#### Scenario: Overlay unmount
- **WHEN** the component unmounts or the view is disposed
- **THEN** its element is removed from the overlay layer and no listener remains

#### Scenario: Anchored node removed
- **WHEN** the anchored node is deleted by an external change
- **THEN** the overlay hides, the callback is called once, and nothing is submitted for the stale ID

#### Scenario: Editor unmounted or model replaced
- **WHEN** the editor unmounts, or its model is replaced by one without the node, while the overlay stays mounted
- **THEN** the callback is not called

### Requirement: View controls
The react entry point SHALL provide a controls panel component that renders the view's controls (the `view-controls` capability: zoom in, zoom out, fit and lock, their commands, availability, lock state, corner placement and smooth presses) and SHALL decide none of that behaviour itself. It SHALL render plain buttons with stable class names and no required stylesheet, SHALL default to a bottom-left corner placement over the view, and apps MAY restyle, reposition, omit single buttons, replace the icons with their own elements, add buttons of their own as children, or replace it. The icons SHALL be inline vector graphics rather than text glyphs.

#### Scenario: Fit button
- **WHEN** the user presses the fit control with nodes outside the visible area
- **THEN** the viewport changes to show all nodes with the configured padding

#### Scenario: Lock toggle
- **WHEN** the user presses the lock control
- **THEN** the view becomes locked, the control shows the pressed state, and pressing it again restores editing

#### Scenario: Zoom buttons follow the limits
- **WHEN** the zoom reaches the configured maximum, by the button or by the zoom command
- **THEN** the zoom-in button is disabled with the reason "Already at the maximum zoom", and the zoom-out button stays enabled

#### Scenario: Zoom limits respected
- **WHEN** the zoom control is pressed repeatedly at the configured maximum zoom
- **THEN** the zoom stays at the maximum

#### Scenario: App button
- **WHEN** an app passes a button of its own as a child of the panel
- **THEN** it appears after the built-in buttons in the same panel and works like them

#### Scenario: Same behaviour as the plain panel
- **WHEN** the component is used on a view
- **THEN** its buttons enable, disable, press and ease exactly as the view's own controls do

#### Scenario: Replaced icon
- **WHEN** an app passes its own element for the fit icon
- **THEN** the fit button shows it and still runs the fit command

### Requirement: One event channel and a generic state hook
The view SHALL announce every piece of view state an app can follow through the single `view.on` channel: `"viewport"` (at most once per animation frame, after painting), `"selection"` (the node IDs, the connection IDs and the primary entity), `"hover"`, `"lock"` and `"availability"` (raised when a command is registered or removed, the clipboard buffer is filled, or the zoom limits move, which change what a command can do without any other event). There SHALL be no second subscription style on the viewport or the selection. The react entry point SHALL export one generic hook that reads any value from the mounted view and re-renders when a named event fires and the value differs, and the built-in selection, viewport, hover and lock hooks SHALL be written with it. The selection hook SHALL report the selected node IDs, the selected connection IDs and the primary entity with its kind, and SHALL NOT expose the view's internal selection keys. The view's own selection handle and its event SHALL speak the same language: the handle reads and changes the selection by entity (kind and ID), and the `"selection"` event carries the same value as the hook.

#### Scenario: Selection through the event channel
- **WHEN** an app subscribes to `"selection"` and the selection is replaced, extended, then replaced with the same keys
- **THEN** it hears two events carrying the node IDs, connection IDs and the primary entity, and nothing for the repeat

#### Scenario: App-defined state
- **WHEN** a component reads the selection size and the lock flag with the generic hook, naming the `"selection"` and `"lock"` events
- **THEN** it re-renders when either changes and shows the new values, and not otherwise

#### Scenario: Availability follows every trigger
- **WHEN** a toolbar button reads a command's availability and then a command is registered, something is copied, or the zoom limits are set to the current zoom
- **THEN** the button reflects the new state without any selection, model or viewport change

#### Scenario: Hook unmounted from a view
- **WHEN** the generic hook runs before an editor is mounted or during server rendering
- **THEN** it returns the fallback value it was given

### Requirement: Connection chooser survives re-renders
An inline connection chooser passed to the mounting component SHALL NOT abort a choice that is pending when the app re-renders and passes a new function. The view SHALL call the most recent function. The chooser SHALL be installed or removed on the view only when the prop goes between present and absent.

#### Scenario: Chooser that sets state
- **WHEN** a chooser opens a menu by setting app state, the app re-renders with a new chooser function, and the user then picks an option
- **THEN** the request was not aborted and the connection is committed

### Requirement: State hooks read on change only
A state hook SHALL read its value again only after a view or model change it follows, or after its reader or arguments changed, and SHALL NOT read again on every render. A reader that returns a fresh nested value on each call SHALL NOT make the component re-render without end.

#### Scenario: Fresh nested value
- **WHEN** a state hook's reader returns a new object containing a new array on every call
- **THEN** the component renders a bounded number of times

### Requirement: Remount keeps viewport and selection
When the mounting component builds a new view for the same model (the editor hidden and shown again, or a changed remount option), the new view SHALL start with the previous view's viewport and selection, as it already does with the lock state, unless the model itself was replaced.

#### Scenario: Remount with a changed option
- **WHEN** the user zoomed and selected a node and a remount option then changes while the model stays the same
- **THEN** the new view has the same viewport and selection

### Requirement: View handle by reference
The mounting component SHALL accept a `ref` that receives the view handle when a view is mounted and `null` when it is disposed, so the app never keeps a disposed view.

#### Scenario: Unmount clears the ref
- **WHEN** the editor unmounts
- **THEN** the ref holds `null`

### Requirement: Command arguments compared by value
The command hooks SHALL treat command arguments that are equal by value as the same arguments, so an inline argument object does not cause new subscriptions.

#### Scenario: Inline arguments
- **WHEN** a component passes a new but equal argument object on every render
- **THEN** the hook does not resubscribe

### Requirement: Hydration
Server-rendered output of the mounting component SHALL hydrate on the client without a mismatch error, and the view SHALL mount afterwards.

#### Scenario: Hydrate
- **WHEN** the server-rendered markup is hydrated in a browser
- **THEN** no hydration error is reported and a canvas appears

### Requirement: Accessible name prop
The React mounting component SHALL accept a label prop that names the view's root for assistive technology, defaulting to "Node editor". A change of the prop SHALL update the mounted view's accessible name without mounting a new view, and removing the prop SHALL restore the default name.

#### Scenario: Label changes
- **WHEN** the component is rendered with the label "Circuit diagram" and then with "Pump schematic"
- **THEN** the same view stays mounted and its root's accessible name is "Pump schematic"

#### Scenario: Label removed
- **WHEN** the label prop is removed
- **THEN** the root's accessible name is "Node editor"

### Requirement: A theme key rereads the page's theme
The mounting component SHALL accept an optional `themeKey` prop, a string or a number. When its value changes, the view SHALL read the page's `--nodeeditor-*` custom properties again, after the commit that carried the new value and the effects of that commit have run. The first value SHALL cause no reread, an unchanged value SHALL cause none, and a change SHALL NOT remount the view.

#### Scenario: The page sets a property and changes the key
- **WHEN** the app changes a custom property on the container and passes a new `themeKey` in the same render
- **THEN** the view's theme has the new value and the view was not remounted

#### Scenario: The key does not change
- **WHEN** the app re-renders with the same `themeKey`
- **THEN** the view does not read the custom properties again

### Requirement: Minimap prop
The mounting component SHALL take a `minimap` prop with the options of the view's minimap (placement, inset, width and theme), or `false`, and SHALL create, update and remove the minimap with the view. Changing any of them through the prop SHALL apply without remounting the view, and a field dropped from the prop SHALL return to its default, and the minimap SHALL survive a re-render and a Strict Mode remount like the rest of the view.

#### Scenario: Placement through the prop
- **WHEN** the prop changes the placement from bottom-right to top-left
- **THEN** the minimap moves and the viewport, selection and history are unchanged

#### Scenario: Size through the prop
- **WHEN** the prop changes the width and inset
- **THEN** the minimap takes the new size and place and the view is not remounted

#### Scenario: Off
- **WHEN** the prop is `false` or absent
- **THEN** no minimap is created
