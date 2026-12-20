## MODIFIED Requirements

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
