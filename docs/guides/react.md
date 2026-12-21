# Guide: using the editor from React

Audience: application developers who use the editor in a React 19 application.

This page answers how to use the editor in a React app: mount it, read editor state in
components, put React content on a node, and add zoom, fit and lock controls.

Everything here comes from `@paceholder/nodeeditor-js/react`. The model and geometry names
stay in `@paceholder/nodeeditor-js` and the view names in `@paceholder/nodeeditor-js/view`;
each name has exactly one import path, so the react entry never re-exports them. The
component is a thin layer over the [view](../glossary.md#view): read the
[view guide](view.md) first, and [using the model](using-the-model.md) for the model side.

A working example, a React slider inside nodes and an inspector form that edits node data
with undo, is the React demo, `demos/react-app` (`npm run demo`).

## 1. Installing React next to the library

This section answers which React versions work and how to avoid two copies of React.

React is an optional peer dependency (`react` and `react-dom`, version 19 or newer). The
library never bundles it, so your bundle must hold exactly one copy. That is automatic when
the library is installed from a tarball or a git dependency. When a bundler links the
library from a folder (a workspace or `npm install ../nodeeditor-js`), a second copy of
React can be found next to the linked source; tell the bundler to resolve one copy. In Vite
set `resolve.dedupe: ["react", "react-dom"]`; other bundlers use an alias to your app's
`node_modules/react` and `react-dom`. The install options are in
[installing](installing.md).

The entry point is safe to import and to render on a server: nothing runs at import time,
and the canvas is created only after the component mounts in a browser.

## 2. Mounting

This section answers how to put an editor in a component tree and reach its view handle.

```tsx
import { createGraphModel } from "@paceholder/nodeeditor-js";
import { EditorProvider, NodeEditor } from "@paceholder/nodeeditor-js/react";
import { useState } from "react";

function App() {
  // The model holds the graph: keep it in state, not in useMemo.
  const [model] = useState(() => createGraphModel());
  return (
    <EditorProvider>
      <NodeEditor model={model} style={{ height: 600 }} />
      <Inspector />
    </EditorProvider>
  );
}
```

`NodeEditor` renders one container `div` and mounts one view into it. It takes the same
options as `mountView` plus `className` and `style` for the container. The view is created
in an effect and disposed in its cleanup, so Strict Mode's setup, cleanup, setup leaves
exactly one view with one set of listeners.

`EditorProvider` shares the mounted view with components anywhere below it, so a toolbar
or an inspector does not need the view passed down. Without a provider the hooks stay
inert: they return empty values and never throw. `useEditor()` returns the view handle, or
`null` before the editor mounts and after it unmounts.

`NodeEditor` also works without a provider. Give it children, and the components that
read the editor (`ViewControls`, `NodeOverlay`, any component using the hooks) see the
editor they sit in:

```tsx
<NodeEditor model={model} onReady={(view) => (window.editor = view)}>
  <ViewControls />
  <NodeOverlay node={id}>...</NodeOverlay>
</NodeEditor>
```

Children render next to the container `div`, not inside it, so they should render into
the view's overlay layer (the controls and overlays do) or position themselves.
`onReady(view)` receives the view handle each time one is mounted, again after a remount;
use `useEditor()` instead when the code sits below a provider.

To keep the handle yourself, pass a `ref` (a callback or an object from `useRef`). It gets
the view when one is mounted and `null` when that view is disposed, on unmount and before
a remount, so you never hold a disposed view:

```tsx
const view = useRef<ViewHandle | null>(null);
<NodeEditor model={model} ref={view} />
```

One provider serves one editor. If a second `NodeEditor` mounts into a provider that
already has one, the hooks follow the newest and, in development, a warning says so. An
editor that unmounts clears the slot only when the slot is still its own. For two editors
on one page, wrap each in its own `EditorProvider`.

The [model](../glossary.md#model) belongs to your app, not to the component. Unmounting the
editor never changes or disposes the model, and a new `NodeEditor` over the same model
shows the same graph.

### Which prop changes remount

This answers which props can change on a live view and which replace it.

| Kind | Props | What a change does |
| --- | --- | --- |
| Live | `theme`, `themeKey`, `minimap`, `locked`, `label`, `zoomLimits`, `interaction`, `input.chooseConnection` | Applied to the live view. Selection, viewport and any gesture stay; `chooseConnection` can be an inline function (the view always calls the latest one, and a pending choice is kept). |
| Initial | `initialViewport`, `initialFit`, `cssTheme` | Read once at mount and ignored afterwards, like a `defaultValue`. An inline object costs nothing. To move the view later, use `view.viewport.set` or the fit command. |
| Remount | `model`, `shareSceneWith`, `geometry`, `routers`, `routeEditors`, `zOrder`, `painters`, `decorations`, `assets`, `itemState`, `verdicts`, `frameClock`, `input` (on or off), `input.tools`, `input.keymap`, `input.platform`, `input.clipboard` | A fresh view replaces the old one, which is disposed first. |

Every view option is sorted into one of these kinds in the source, so a new option cannot
be added without deciding which kind it is.

Identity decides, not content: a new object with the same fields still remounts. Create
registries, keymaps and similar values once (module scope, or `useState(() => ...)` inside
a component), as the example does. Use `useState`, not `useMemo`, for anything that holds
state, the model above all: React may drop a memoized value, and Fast Refresh does, which
would replace the graph with an empty one.

When a remount happens for the same model (a remount prop changed, or the editor was hidden
with `<Activity>` and shown again), the new view starts with the viewport, the selection
and the lock state the previous one had. A different model starts fresh. If you pass your
own `itemState`, the selection lives there. In development the component warns once when
the view remounts on three renders in a row, which usually means a remount prop is created
anew on every render.

### Theme and interaction options describe the whole value

This answers what happens when a `theme` or `interaction` prop changes.

`theme` and `interaction` are replaced, not patched, when they change: a key you drop
is back at its default (or at the value of the page's `--nodeeditor-*` custom properties, which sit below the prop), and removing the prop restores the default theme or interaction options.
The imperative `view.setTheme(patch)` and `view.setInteractionOptions(patch)` still merge. The design
tokens of the page need no prop: the component's `className` or `style` can set the `--nodeeditor-*`
properties ([design tokens](theming.md)); `cssTheme={false}`
turns them off at mount, and the view handle has `refreshTheme()` and the `"theme"` event.
When the page's theme changes in a way the view cannot see, such as a stylesheet that loads later, pass a `themeKey` (the theme's name, say) and change it when the new values are in place: the view reads the properties again after that commit and its effects. The first value does nothing, and an unchanged one does nothing. The
component compares these props by value (plain data, entry by entry; functions by
identity), so an inline object costs nothing while its contents are unchanged.

### The accessible name

This answers how to name the editor for assistive technology.

`label` is the name assistive technology announces for the editor, "Node editor" when the
prop is absent. A change renames the mounted view without a remount, and removing the prop
restores the default: `<NodeEditor model={model} label="Circuit diagram" />`.

### Zoom limits and the first fit

This answers how to bound the zoom and fit the content when the editor appears.

`zoomLimits` bounds wheel, pinch, button and fit zoom, and it is a live prop: it is
compared by its `min` and `max`, so an inline object is fine and a change updates the
mounted view. A value the view cannot use (a `min` above the `max`, say) is ignored with a
development warning and the previous limits stay, so a transient bad value from state
cannot unmount the tree. `initialFit` fits the content once when the view first has a size
(or, for a model that is empty then, when its first nodes arrive, unless the user moved the
view first) and is skipped when `initialViewport` is given. The handle's `dropTarget` is the same
object as on a plain view ([drop target](view.md#drop-target-content-dragged-in-from-outside)).

## 3. The lock: uncontrolled or controlled

This answers who owns the view lock in a React app. What the lock refuses and allows is in
[the view lock](view.md#the-view-lock).

Without a `locked` prop the view owns the flag. The lock button of `ViewControls` and
`view.setLocked` change it, `onLockedChange(locked)` reports every change, and a remount
(a new geometry registry, say) starts the new view in the same state. `useViewLocked()`
follows it.

With a `locked` prop the prop is the truth, like a controlled input. It is applied whenever
it changes, with no remount. A press of the lock button or a `view.setLocked` call is
reported to `onLockedChange` as an attempt, and the view stays at the prop until you pass a
new value. So an app that accepts the change keeps the lock in state:

```tsx
const [locked, setLocked] = useState(false);
<NodeEditor model={model} locked={locked} onLockedChange={setLocked} />
```

An app that must never let the user unlock (a read-only viewer) passes `locked` alone, or
leaves the lock button out with `<ViewControls buttons={{ lock: false }} />`.

A toolbar built on `useHistory` still shows undo as enabled while locked, because the
history belongs to the model; the undo command itself is refused.

## 4. Reading editor state

This section answers which hooks read the editor, and when each one re-renders.

Hooks read the editor through `useSyncExternalStore` with stable values: a hook returns
the same object while nothing it reports has changed, so it can sit in a dependency list.

| Hook | Returns | Re-renders when |
| --- | --- | --- |
| `useSelection()` | `{ nodes, connections, groups, primary }`: the selected IDs and the primary entity with its kind | the selection changes |
| `useViewport()` | the pan and zoom | the viewport changes, at most once per frame |
| `useHover()` | the hovered node, port or connection, or `null` | the hovered entity changes |
| `useViewLocked()` | `boolean` | the lock changes |
| `useCommand(id, args?)` | `{ available, rejection, run }` for one button | the answer changes: selection, model, history, lock, viewport or availability events |
| `useCommandAvailability(id, args?)` | whether the command can run now, with the reason if not | selection, model, history, lock, viewport or availability events alter the answer |
| `useHistory()` | `canUndo`, `canRedo`, the undo and redo labels, and the reasons when they cannot run | the history state changes |
| `useNode(id)` | the node's record, or `undefined` while absent | a committed change touched that node |
| `useConnection(id)` | the connection's record, or `undefined` | a committed change touched that connection |
| `useEditorState(read, events, { fallback, isEqual? })` | any value you read from the view | one of the named view events fires and the value differs |

`primary` is `{ kind: "node" | "connection" | "group", id }`, or `undefined` for an empty
selection. `useSelection` returns the same value as `view.selection.state()` and the
`"selection"` event. To change the selection from React, call
`view.selection.replace([{ kind: "node", id }])` on the handle from `useEditor()`.

### Your own state: `useEditorState`

`useEditorState` is what the selection, viewport, hover and lock hooks are written with.
Use it for state of your own: `read` gets the view handle, `events` names the view events to
follow (any event of `view.on` except `"context-menu"`, for example `"viewport"`,
`"selection"`, `"hover"`, `"lock"` or `"availability"`), and `fallback` is the value before
an editor is mounted and on the server. `read` and `events` can be written inline; the
subscription follows the event names. `isEqual` defaults to a shallow comparison, so a
`read` that builds a new object or array on every call (as below) does not re-render while
its entries are unchanged. The hook calls `read` again only after one of the named events
fires or when you pass a different `read` function, so even a `read` that returns a new
nested value each time cannot loop. Pass your own `isEqual` for a deeper value.

```tsx
function SelectionBadge() {
  const { count, locked } = useEditorState(
    (view) => ({ count: view.selection.size, locked: view.locked }),
    ["selection", "lock"],
    { fallback: { count: 0, locked: false } },
  );
  return <span>{count} selected{locked ? " (locked)" : ""}</span>;
}
```

### Subscription granularity

This answers how a busy editor is kept from re-rendering the whole app.

- **Pointer samples never become React state.** A drag produces many pointer events per
  frame. The view applies them to its own scene; the hooks above see only committed edits
  and coalesced notifications. The viewport hook is notified at most once per animation
  frame, however many pan samples arrive.
- **A node hook wakes only for its node.** `useNode(id)` subscribes to one entity through
  one dispatcher per provider. Dragging node A re-renders a component showing node B zero
  times. The dispatcher belongs to the model, so a remount that keeps the model (a new
  geometry registry, say) keeps the hooks subscribed. It listens to the model only while
  some entity hook is registered. A model `reset` wakes every entity hook, because
  everything may have changed.
- **Coarse hooks are coarse on purpose.** `useSelection` re-renders on every selection
  change, `useHistory` on every history change. Keep such components small, and put the
  fine-grained reads (one node's title, say) in a child that calls `useNode`.
- **Entity hooks cover nodes and connections.** A change to a node's ports alone does not
  wake `useNode`; the record holds the port IDs, not the port contents.

```tsx
function Inspector() {
  const { primary } = useSelection(); // renders when the selection changes
  return primary?.kind === "node" ? (
    <NodeDetails id={primary.id} />
  ) : (
    <p>Select a node.</p>
  );
}

function NodeDetails({ id }: { id: NodeId }) {
  const node = useNode(id); // renders when this node changes, not while others are dragged
  return <h2>{node?.title ?? "removed"}</h2>;
}
```

### Toolbars

This answers how to build a button that runs an editor command.

`useCommand(id, args?)` is what a toolbar button needs: `available`, the `rejection` while
it cannot run, and a `run()` that executes it. The IDs are in `COMMAND_IDS` from
`@paceholder/nodeeditor-js/view`. The answer follows the selection, the model, the history,
the view lock, the viewport and the `"availability"` event, and the object keeps its
identity while it is unchanged. `args` is compared by value, so an inline object equal to
the last one costs nothing.

```tsx
function DeleteButton() {
  const del = useCommand(COMMAND_IDS.delete);
  return (
    <button
      type="button"
      disabled={!del.available}
      title={del.rejection?.message ?? "Delete"}
      onClick={del.run}
    >
      Delete
    </button>
  );
}
```

`useCommandAvailability(id, args?)` is the read-only part when you do not need `run`, and
`useHistory` reports the undo and redo labels.

A read-only model gets an inert history: `useHistory` reports nothing to undo. The test is
`hasHistory(model)` from `@paceholder/nodeeditor-js/view`, a type guard you can use for your
own models too: it holds for any model that provides `historyState()`.

## 5. Content anchored to a node

This section answers how to show React content at a node: a popover, an inline editor, a
control, a status badge.

`NodeOverlay` attaches one slot to the view's overlay layer and portals its children into
it, so the content is ordinary React (it keeps your context providers) but is positioned by
the view and follows the node through pan, zoom and node moves. It is a `node` anchor of the
view's overlay ([overlays](view.md#6-overlays-html-content-on-the-view)), with the same
defaults.

```tsx
<NodeOverlay node={id} placement="top" offset={6}>
  <Popover />
</NodeOverlay>
```

| Prop | Meaning |
| --- | --- |
| `node` | The anchored node. |
| `placement` | Where the content sits relative to the node's body, one of nine: the four edges, the centre or a corner. Default `"top-left"`. |
| `offset` | Gap in CSS pixels for the edge placements. |
| `scale` | Scale the content with zoom instead of keeping its size. |
| `pointer` | `"controls"` (default) or `"all"`: which parts of the content take pointer input. |
| `minDetail` | The lowest level of detail at which the content shows. Default `"full"`. |
| `onNodeGone` | Called once when the node is removed from the model the editor shows. |

Rules and limits:

- **Absent node.** While the node is absent the slot is hidden and `onNodeGone` fires once.
  Nothing throws. Only a removal counts: unmounting the editor, or giving it another model,
  does not call `onNodeGone`, and a node that was never in the model does not either.
- **Pointer input.** With `pointer="controls"` only controls in the content take a press:
  form fields, buttons, links, editable text, and elements marked
  `data-nodeeditor-control`. A press, a wheel turn or a hover anywhere else acts on the node
  underneath, so the node can still be selected and dragged through its content. With
  `pointer="all"` the content keeps every press and the wheel, as a popover or a scrollable
  list needs.
- **Level of detail.** By default the content shows at full detail only, like the painters'
  text, so zoomed out it goes away. `minDetail` picks a lower level (`"reduced"`,
  `"minimal"`, or `"overview"` for every zoom), as a popover beside a node wants.
- **Keys.** Keys pressed in the content (a focused button, a text field) never run graph
  commands such as delete.
- **Scope.** The overlay layer is for a handful of nodes at a time, such as the hovered or
  selected node. It is not a way to draw a React component inside every node of a large
  graph; node bodies are painted on the canvas.

For a hover popover, `useHover()` gives the entity and `view.on("hover", ...)` gives the
node's screen rectangle in the event. A delay before showing a tooltip is yours to
implement.

## 6. Zoom, fit and lock controls

This section answers how to add the ready-made control panel, and how to build your own.

`<ViewControls />` is a small optional panel of plain buttons: zoom in, zoom out, fit to
content and a lock toggle. It sits in the bottom-left corner of the view by default and
is drawn in the view's theme, with nothing for you to import; your CSS on its class names wins
over that look. Buttons have stable class names (`nodeeditor-controls`,
`nodeeditor-controls__zoom-in`, and so on) for styling, and inline SVG icons that follow
`currentColor`; the lock icon is open or closed to match the state. The zoom and fit
buttons run the view's commands (`view.zoomIn`, `view.zoomOut`, `view.fitAll`) eased, so zoom in
is disabled at the maximum zoom and zoom out at the minimum, with the reason as tooltip.

```tsx
<ViewControls corner="bottom-right" buttons={{ lock: false }} zoomFactor={1.5} />
```

| Prop | Meaning |
| --- | --- |
| `corner` | `"bottom-left"` (default), `"bottom-right"`, `"top-left"`, `"top-right"` or `"none"` for no panel. |
| `buttons` | Set `zoomIn`, `zoomOut`, `fit` or `lock` to `false` to leave a button out. |
| `zoomFactor` | Zoom factor of one press. Default 1.4. |
| `labels` | Accessible names and tooltips, for localization. |
| `icons` | Replace an icon: `zoomIn`, `zoomOut`, `fit`, `locked` or `unlocked`, each any React element. |
| `children` | Buttons of your own, after the built-in ones (see below). |
| `className`, `style` | Restyle the panel. |

The panel is drawn in the overlay layer, so a press or a wheel turn on it never reaches
the canvas. To add a button, pass `ControlsButton` as a child; it is a plain `button`
with the panel's class, an accessible `label`, `disabled`, `title` and, for a toggle,
`pressed`:

```tsx
<ViewControls>
  <ControlsButton label="Snap to grid" pressed={snap} onClick={() => setSnap(!snap)}>
    #
  </ControlsButton>
</ViewControls>
```

The panel only draws the view's controls controller, the same one the plain `mountViewControls`
uses, so the two behave alike. The types `ControlsCorner`, `ControlsButtonName` and
`ControlsIcon` come from `@paceholder/nodeeditor-js/view`. An app that wants entirely different controls builds them with `useCommand`
(`useCommand("view.zoomIn")` gives `{ available, rejection, run }`), `useViewLocked` and
`view.setLocked`.

The editor's `minimap` prop turns on the minimap, a picture of the whole document with a draggable frame for the main view's area (`<NodeEditor model={model} minimap={{ placement: "top-right" }} />`).
The prop describes the whole minimap: changing its corner, `width`, `inset` or `theme` applies
without remounting the view, a field you drop returns to its default, and `false` or no prop
hides it.

## 7. Testing components

This section answers how the repository tests the React layer.

Hooks need a real DOM and a mounted view, so the repository tests them in browser mode
(`npm run test:browser`) with a small render helper in `src/react/test-support`. The
server-render test runs in the Node project (`npm test`) and checks that the entry point
imports and renders to a string without a browser.

Previous: [Theming](theming.md) | Next: [Groups](groups.md)
