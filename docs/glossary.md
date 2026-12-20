# Glossary

Audience: everyone who reads these pages or the code.

Each word below has one meaning in these pages. The link after each entry goes to the page
that explains it most.

## The model and what it holds

### Model

The object you work with. You create it with `createGraphModel()` or
`createSyncedModel()`, change it through commands and read it through its reader. It holds
the graph, the undo history and the events. See [using the model](guides/using-the-model.md).

### Graph

The content of a model: its nodes, ports, connections and groups. See
[what the model stores](concepts/architecture.md#3-what-the-model-stores).

### Document

A saved file: the graph, plus the viewport and the selection if you ask for them, as
versioned JSON text. `saveDocument` writes one and `loadDocument` reads one. See
[the document format](reference/format.md#2-document).

### Snapshot

A graph as plain JSON (`GraphSnapshot`): the shape of the file format. `exportSnapshot`
makes one from a model and `loadSnapshot` replaces a model's graph with one. See
[the graph snapshot](reference/format.md#1-graph-snapshot).

### Reader

Read-only access to a graph (`GraphReader`): look up nodes, ports, connections and groups,
and the graph's revision. `model.reader` reads the displayed state. On a synced model,
`model.confirmedReader()` reads the confirmed state. See
[using the model](guides/using-the-model.md).

### View

What `mountView()` puts on the page: the canvases that draw a model, and the tools that
turn pointer and keyboard input into commands. A view keeps no graph of its own; the
selection and the viewport belong to the view, not to the graph. See
[rendering in the browser](guides/view.md).

### Layer

One of the three canvases a view stacks: the background (the grid), the scene (group
frames, connections, nodes and ports) and the interaction layer (drag previews, the
marquee, presence). Each is redrawn on its own, only when something it shows changed. A DOM
overlay for HTML elements sits on top. See
[the three layers](guides/view.md#the-three-layers).

## Looks

### Theme

The values a view paints with: colours, line widths, the font, the grid and the port shape. Each
view has its own. It is built in layers: the built-in default (dark), then the page's CSS custom
properties, then what your code sets, which wins. See
[design tokens](guides/theming.md).

### Design token

One named value of the theme, such as the node fill. Each has a CSS custom property that a page
can set, and a key that code can set. The guide lists them all in
[the token reference](guides/theming.md).

### Decoration

A mark the app chooses through the view's decoration policy, by a rule that applies to any node
type or connection kind, from the data: a node's status border, an arrow at a wire's head, a
mark on a port. It sits at an anchor (a point inside a node's body, its outline, a port, a
wire's end, a point along a wire, the whole wire) and is drawn after the painters. A look that
belongs to one type is the painter's; one that differs only in colour or width is the theme's.
See [decorations](guides/view.md#decorations-what-the-app-shows-on-nodes-and-wires).

### Library mark

A mark the library draws itself and no policy changes: the selection outline, the padlock of a
node a drag cannot move and the error state of a painter that threw, and, in the shape of the port
they belong to, the grab cue on a wire, the point at the loose end of a dragged wire, the outline
of snapped or held ports and the [joint mark](#joint-mark). See
[library marks](guides/view.md#library-marks).

### Hold to connect

An optional way to connect: drag a node until its ports lie on another node's ports and hold it
there for a moment; the release connects them. See
[hold to connect](reference/interaction.md#4e-hold-to-connect).

### Joint mark

What is drawn instead of a wire while the two connected ports lie on the same point: the glyphs
of both ports, filled in the wire's colour. See
[connected ports at the same point](guides/view.md#connected-ports-at-the-same-point).

## The four kinds of entity

### Node

A box in the graph, with a type, a position, a size and an ordered list of ports
(`NodeRecord`). Its node type is registered with `createNodeTypeRegistry`. See
[what the model stores](concepts/architecture.md#3-what-the-model-stores).

### Port

A point on a node where connections attach (`PortRecord`). It has a `type`, a plain string
that the default connection policy compares and that picks the port's look, and a `limit`
(unlimited when omitted). It may have a `name` unique within its node, a `label` shown next
to it, a [signature](#signature) and a `placement` (a point on the node with an
[orientation](#orientation)). A port has no direction; input and output are a meaning that
the app, or the optional [dataflow layer](#dataflow-layer), gives to a port. See
[ports and connections](concepts/ports-and-connections.md).

### Signature

A port's own description, any JSON value the app chooses: a word such as `"plus"`, or an
object such as `{ end: "plus", domain: "electrical" }`. The library stores, copies, compares
and restores it and never reads inside; the app's rules read it (`compatible`, `sideOf`,
`kindOf`). The [dataflow layer](#dataflow-layer) writes `{ flow: "input" }` or
`{ flow: "output" }`. See [ports and connections](concepts/ports-and-connections.md).

### Orientation

The direction in which a wire leaves a port, in degrees, clockwise as seen on screen: 0
points right, 90 down, 180 left and 270 up. Any finite number is allowed, and -45 is the
same as 315. A node's rotation counts quarter turns the same way, so one quarter turn adds
90; mirroring flips the angle left for right (45 becomes 135). A port's `placement` is a
point on the node, as fractions of the body box between 0 and 1, with an optional
orientation; without one the port faces outward from the nearest edge. See
[node geometry](reference/geometry.md#node-geometry).

The `orientation` field of a route constraint is a different thing: the axis of a pinned
segment, `horizontal` or `vertical`. The card layout (ports left and right, or top and
bottom) is the type `CardLayout`.

### Connection

A wire between two ports (`ConnectionRecord`). Its two ends, each a node and a port, are in
`ends` in the order they were drawn; the order has no meaning, and nothing turns a
connection round. It has its own ID, so it is never addressed by its two ports. See
[connecting](guides/using-the-model.md#3-connecting-and-what-a-rejection-looks-like).

### Direction

Which way a connection runs: one way from a tail port to a head port, both ways, or none. The
model's connection direction policy works it out from the connection's ports and nodes; it is
never stored. Direction is not data flow: a diagram that moves no data can still point one
way. See [connection direction](guides/view.md#connection-direction).

### Group

A frame around some nodes, with a title and a lock (`GroupRecord`). A node is in at most
one group, and a group changes nothing about ports or connections. See
[groups](guides/groups.md).

## Input and output

### Dataflow layer

The optional entry point `@paceholder/nodeeditor-js/dataflow`. It gives the words input and
output a meaning: port helpers that write a [flow](#flow) and give an input one wire, a
connection policy that joins an output to an input, a card with inputs on one side and
outputs on another, and readers that find the inputs and outputs of the graph. It is built
from public core parts only, and core, view and react never import it. It never moves or
computes values. See [the dataflow guide](guides/dataflow.md).

### Flow

The field of a port's [signature](#signature) that the [dataflow layer](#dataflow-layer)
reads: `"input"` or `"output"`. A port without it has no flow, and the dataflow rule joins it
only to another port without one. `flowOf(port)` reads it.

## Edits

### Patch

A list of operations on the graph: add, remove, or update with the old and the new value.
Every change is one patch, and undo applies the inverse patch (`invertPatch`). See
[the patch underneath](guides/using-the-model.md#8-the-patch-underneath).

### Command

An intent such as "connect these two ports" or "move these nodes" (`Command`). The model
plans it into a patch, asking the policy where needed; `model.execute(command)` plans and
applies it. See [how an edit flows](concepts/architecture.md#4-how-an-edit-flows).

### Policy

The rules that decide whether a connection may be made (`ConnectionPolicy`; the default is
`createDefaultConnectionPolicy()`). For a proposed connection it accepts, refuses with a
reason, offers a choice of plans, or asks to wait. See
[connecting](guides/using-the-model.md#3-connecting-and-what-a-rejection-looks-like).

### Adapter

The part inside a model that decides whether a patch is accepted (`ModelAdapter`). A local
model's adapter accepts at once; a synced model's adapter waits for the backend's answer.
You choose one by calling `createGraphModel()` or `createSyncedModel()`. See
[who decides](concepts/architecture.md#5-who-decides-adapters-confirmed-and-displayed-state).

## Backends and synced models

### Backend

The place where the real document lives when the app uses a synced model: a server, a
database, or another program, remote or in the same page. The library never talks to it.
See [where the code runs](concepts/architecture.md#where-the-code-runs).

### App (app code)

Your code: it embeds the editor, creates the model and the view, and with a synced model it
is the only code that talks to the backend. It sits between the backend and the model on
both paths: the [sync path](#sync-path) (it calls `syncGraph`) and the
[edit path](#edit-path) (it receives `onSubmit` and sends the answer back). See
[the sync path and the edit path](concepts/architecture.md#the-sync-path-and-the-edit-path).

### Local model

A model made with `createGraphModel()`. It keeps the graph itself, accepts every allowed
edit at once and keeps its own undo history. See [using the model](guides/using-the-model.md).

### Synced model

A model made with `createSyncedModel()`, for a graph that a backend keeps. It shows each
edit at once, hands it to the app's `onSubmit` callback and waits for the answer. See
[the synced-model guide](guides/synced-model.md).

### Sync

Telling a synced model what the backend holds, on the [sync path](#sync-path): the
app calls `model.syncGraph(graph, revision)` with the whole graph, and the model applies
only the difference, as one change. It is not a reset: selection, history and gestures on
untouched entities survive. Edits go the other way, on the [edit path](#edit-path),
through `onSubmit`. See
[the sync path and the edit path](concepts/architecture.md#the-sync-path-and-the-edit-path) and
[syncing](guides/synced-model.md#3-syncing-the-backends-graph).

### Sync path

Sync path: backend -> model -> view. The backend's graph reaches the screen: the app code
reads it from the backend and calls `model.syncGraph(graph, revision)`, the synced model
updates its confirmed and displayed state, and the view draws the displayed state. See
[the sync path and the edit path](concepts/architecture.md#the-sync-path-and-the-edit-path).

### Edit path

Edit path: view -> model -> backend. A user action reaches the backend: the view runs a
command, the model shows the edit at once and hands it to the app's `onSubmit`, the app
code sends it to the backend, and the answer comes back through the promise or
`model.settle`. See
[the sync path and the edit path](concepts/architecture.md#the-sync-path-and-the-edit-path).

### Confirmed state

What the backend has agreed to: the last synced graph, plus the edits the backend accepted
since. `model.confirmedReader()` reads it, and saving and exporting use it, so an edit the
backend has not answered is never written. See
[the synced-model guide](guides/synced-model.md#1-who-talks-to-the-backend).

### Displayed state

The confirmed state plus the pending edits that still apply, in the order they were made.
It is what the view shows, and `model.reader` reads it. On a local model the displayed and
the confirmed state are the same. See
[the synced-model guide](guides/synced-model.md#1-who-talks-to-the-backend).

### Pending edit

An edit the backend has not answered yet. `model.pendingEdits()` lists them in the order
they were made, each `pending`, `conflicted` (it no longer applies after a sync) or
`unknown` (the answer was lost). See
[pending edits](guides/synced-model.md#5-pending-edits-conflicts-and-unknown-outcomes).

## A word with a narrow meaning

### Host

An ordinary word, used where it fits: the element a view mounts into, or an object that a
command or a tool talks to (`CommandHost`, `EffectHost`, `AutoPanHost`,
`ConnectionChoiceHost`). It is not a name for the [backend](#backend) or for the
[app](#app-app-code); where a sentence is about one of those, it says which, so the reader
never has to guess.

Previous: [Reading order](index.md) | Next: [Where the code runs](concepts/architecture.md#where-the-code-runs)
