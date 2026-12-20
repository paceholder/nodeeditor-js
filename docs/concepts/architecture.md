# Architecture

Audience: contributors, and users who want to know what happens under the API.

This page explains how the library is put together and why. It covers where the code
runs, the packages and their layers, the main objects and what holds what, the design
principles, what the [model](../glossary.md#model) stores, how an edit flows, who decides
whether an edit is kept, how things are drawn, how input becomes edits, and where each
part lives in the source tree. The guides show how to use each part; this page links to
them instead of repeating them.

## Where the code runs

This section answers where each part runs and which code talks to the backend. The words
are defined in the [glossary](../glossary.md).

The whole library runs in the page, next to your [app code](../glossary.md#app-app-code). It
never opens a network connection. When the real document lives in a
[backend](../glossary.md#backend) (a server, a database, or another program), your app code is
the only code that talks to it. The chain is always the same, in this order:

**backend → app code → [synced model](../glossary.md#synced-model) → [view](../glossary.md#view)**

With a [local model](../glossary.md#local-model) there is no backend: the model keeps the
graph itself, and the chain is just app code, model, view.

```mermaid
flowchart LR
  backend[("<b>Backend</b><br/>server, database or another program<br/><i>keeps the real document</i>")]
  subgraph page["The page (browser)"]
    app["<b>App code</b><br/>yours: creates the model and the view,<br/>talks to the backend"]
    subgraph lib["The library: no network access"]
      model["<b>Synced model</b><br/>graph, commands, history, events"]
      view["<b>View</b><br/>canvases, tools, input"]
    end
  end
  backend <-->|"your own requests,<br/>in your own protocol"| app
  app --> model
  model --> view
```

A backend that lives in the same page (a database in the browser, say) changes nothing in
this picture: the app code still sits between it and the model.

### The sync path and the edit path

This answers which side calls which function. Data moves between the backend and the
view along two paths, the sync path and the edit path, and the app code sits between the
backend and the model on both. The view talks only to the model, and the app code is the
only code that talks to the backend.

#### Sync path: backend -> model -> view

The backend's graph reaches the screen. This path starts with `syncGraph`:

1. The app code reads the backend's graph, in its own protocol.
2. The app code calls `model.syncGraph(graph, revision)`. The graph has the JSON shape of
   [format.md](../reference/format.md); `revision` is the backend's own token for that version, so an
   older read that arrives late is ignored.
3. The synced model updates its [confirmed state](../glossary.md#confirmed-state) and its
   [displayed state](../glossary.md#displayed-state): it works out what differs from what it
   shows and applies only that, as one change.
4. The view draws the displayed state.

#### Edit path: view -> model -> backend

A user action reaches the backend. This path ends in the hand-over to `onSubmit` and
the answer that comes back:

1. The user acts in the view: drags a node, deletes, connects two ports.
2. The view turns the gesture into a [command](../glossary.md#command) and runs it on the
   model.
3. The model plans a [patch](../glossary.md#patch), shows it at once in the displayed state
   (a [pending edit](../glossary.md#pending-edit)), and hands it to the app's `onSubmit`
   callback.
4. The app code sends the edit to the backend.
5. The backend's answer comes back to the model: as the promise `onSubmit` returned, or
   later through `model.settle(operationId, answer)`. The answer is `accepted`,
   `rejected` (with a rejection) or `unknown`.

```mermaid
flowchart LR
  subgraph down["Sync path: backend -> model -> view"]
    direction LR
    b1[("Backend")] -- "the stored graph" --> a1["App code"]
    a1 -- "syncGraph(graph, revision)" --> m1["Synced model"]
    m1 -- "displayed state" --> v1["View"]
  end
  subgraph up["Edit path: view -> model -> backend"]
    direction RL
    v2["View"] -- "a command" --> m2["Synced model"]
    m2 -- "onSubmit(submission)" --> a2["App code"]
    a2 -- "the edit" --> b2[("Backend")]
    b2 -.->|"stored or refused"| a2
    a2 -.->|"the answer: returned, or settle"| m2
  end
```

The model never calls the backend and the backend never calls the model. The view reads
the displayed state and runs commands, nothing else.

### A drag on a local model

What happens, step by step, when a user drags a node on a local model:

```mermaid
sequenceDiagram
  actor U as User
  participant V as View
  participant M as Local model
  U->>V: press on a node and drag
  V->>V: preview on the interaction layer (the model is not touched)
  U->>V: release
  V->>M: execute moveNodes
  M->>M: plan the patch, check it, apply it at once
  M->>M: one undo entry
  M-->>V: "change" event (origin local)
  V->>V: repaint the scene layer
```

### A drag on a synced model

The same drag when the model is synced and the backend accepts the edit:

```mermaid
sequenceDiagram
  actor U as User
  participant V as View
  participant M as Synced model
  participant A as App code
  participant B as Backend
  U->>V: drag a node and release
  V->>M: execute moveNodes
  M->>M: apply to the displayed state, keep it as a pending edit
  M-->>V: "change" event (origin local): the node is shown moved at once
  M->>A: onSubmit(submission)
  A->>B: send the edit (decodeIntents names what it does)
  B-->>A: stored
  A-->>M: { status: "accepted" }
  M->>M: the edit joins the confirmed state (no new event, nothing to repaint)
```

### An edit the backend refuses

The same drag when the backend refuses it:

```mermaid
sequenceDiagram
  actor U as User
  participant V as View
  participant M as Synced model
  participant A as App code
  participant B as Backend
  U->>V: drag a node and release
  V->>M: execute moveNodes
  M-->>V: "change" event: the node is shown moved at once
  M->>A: onSubmit(submission)
  A->>B: send the edit
  B-->>A: refused
  A-->>M: { status: "rejected", rejection }
  M->>M: displayed state = confirmed state + the other pending edits
  M-->>V: one "change" event (origin external): the node goes back
  M-->>A: "failure" event with the rejection, to tell the user
```

With the default local history, a refused edit also leaves the undo stack. The rollback
itself is not an undo entry.

### A sync that arrives while an edit waits

What happens when the backend's graph changes while one of the user's edits is still
unanswered:

```mermaid
sequenceDiagram
  actor U as User
  participant V as View
  participant M as Synced model
  participant A as App code
  participant B as Backend
  U->>V: drag node n1 and release
  V->>M: execute moveNodes
  M-->>V: n1 is shown moved at once (pending edit)
  M->>A: onSubmit(submission)
  A->>B: send the edit
  Note over B: another client moves node n2
  B-->>A: change notification
  A->>B: read the whole graph
  B-->>A: graph and revision 8
  A->>M: syncGraph(graph, 8)
  M->>M: the graph becomes the confirmed state,<br/>the pending edit is applied again on top
  M-->>V: one "change" event (origin external): n2 moves, n1 stays where the user put it
  B-->>A: the edit is stored
  A-->>M: { status: "accepted" }
```

If the pending edit no longer applies to the synced graph (another client deleted n1, say),
the model drops it from the display, marks it conflicted and publishes a `conflict` event.
The full rules are in the [synced-model guide](../guides/synced-model.md).

## 1. The big picture

This section answers how the library is split into packages and which part may depend on
which.

```mermaid
flowchart TB
  react["<b>@paceholder/nodeeditor-js/react</b><br/>provider, mount component, hooks, node overlay, view controls<br/><i>React peer dependency</i>"]
  view["<b>@paceholder/nodeeditor-js/view</b><br/>Canvas2D layers, painters, assets, overlays, tools, DOM input<br/>building blocks: <b>@paceholder/nodeeditor-js/view/advanced</b><br/><i>browser, only after mountView()</i>"]
  core["<b>@paceholder/nodeeditor-js</b> (core)<br/>records, IDs, patches, history, commands, policy,<br/>synced model, snapshot format, geometry, spatial index<br/><i>headless: runs in Node</i>"]
  dataflow["<b>@paceholder/nodeeditor-js/dataflow</b> (optional)<br/>input and output ports, output-to-input policy,<br/>card sides, readers<br/><i>headless: runs in Node</i>"]
  react -- depends on --> view
  view -- depends on --> core
  dataflow -- depends on --> core
```

One npm package with five entry points: core, view, view/advanced (the view's building
blocks), react and dataflow. Each public name has exactly one entry point. Dataflow is
optional: it gives the words input and output a meaning (see
[the layers](layers.md)), it depends on core only, and core, view and react never import it.
The rules that keep the layers apart are release gates, not style preferences:

- **Core is headless**. It never touches the DOM, `window`, Canvas, or React.
  `npm run typecheck` compiles `src/core` and `src/dataflow` with no DOM type definitions,
  so a stray `document` reference fails the build.
- **Nothing happens at import time**. Importing the view during server-side
  rendering is safe; browser work starts in `mountView()`.
- **Views never own data.** Everything a [view](../glossary.md#view) shows is derived from
  the model and can be rebuilt from it.

### Main interfaces and what holds what

This answers which object holds which, from the model up to React.

```mermaid
flowchart BT
  subgraph core["core (@paceholder/nodeeditor-js)"]
    model["<b>GraphModel</b> or <b>SyncedModel</b><br/>createGraphModel() / createSyncedModel()<br/><i>plans commands into patches</i>"]
    types["<b>NodeTypeRegistry</b>"]
    policy["<b>ConnectionPolicy</b>"]
    adapter["<b>ModelAdapter</b><br/>local adapter, or the synced model's"]
    reader["<b>GraphReader</b><br/>displayed state"]
    history["history<br/>local undo stack, or the backend's"]
    validators["<b>PatchValidator</b> list<br/>capabilities, connection policy, the app's own"]
    scene["<b>GeometryScene</b>"]
    index["<b>SpatialIndex</b><br/>AabbTree by default"]
    georeg["<b>GeometryRegistry</b>"]
    routes["<b>RouterRegistry</b><br/>straight, Bezier, orthogonal routers"]
  end
  subgraph view["view (@paceholder/nodeeditor-js/view)"]
    handle["<b>ViewHandle</b><br/>mountView()"]
    painters["<b>PainterRegistries</b><br/>node, port glyph, connection,<br/>group frame, background"]
    editors["<b>RouteEditorRegistry</b>"]
    selection["<b>ViewSelection</b>"]
    commands["<b>CommandRegistry</b> + keymap"]
    input["<b>DomInput</b>"]
    router["<b>ToolRouter</b><br/>tool slots, each a <b>Tool</b>"]
    overlay["overlay<br/>(<b>OverlayHandle</b> per element)"]
    scheduler["<b>FrameScheduler</b>"]
  end
  subgraph react["react (@paceholder/nodeeditor-js/react)"]
    editor["<b>NodeEditor</b>"]
    provider["<b>EditorProvider</b> + hooks"]
  end
  model -- holds --> adapter
  model -- holds --> types
  model -- holds --> policy
  adapter -- holds --> reader
  adapter -- holds --> history
  adapter -- holds --> validators
  validators -.->|"asks"| policy
  handle -- holds --> scene
  scene -- holds --> index
  scene -.->|"uses"| georeg
  scene -.->|"uses"| routes
  scene -.->|"reads"| reader
  handle -- holds --> georeg
  handle -- holds --> routes
  handle -- holds --> painters
  handle -- holds --> editors
  handle -- holds --> selection
  handle -- holds --> commands
  handle -- holds --> input
  handle -- holds --> router
  handle -- holds --> overlay
  handle -- holds --> scheduler
  input -.->|"routes input to"| router
  router -.->|"commands (execute)"| model
  commands -.->|"commands (execute)"| model
  editor -- "holds (mountView)" --> handle
  provider -.->|"reads"| handle
```

A solid arrow means "holds": the object at the arrow's tail creates or keeps the one at
its head, and disposes it. A dotted arrow means "uses" or "reads". There is no
inheritance: the code base has no class hierarchies, so every part is an object made by a
`create...` function and passed to the parts that need it. The view sees the model only
through two narrow interfaces, `ViewModel` (reads and change events) and `EditableModel`
(commands, undo and redo), so a view never knows which adapter is behind a model. The
geometry scene and the registries it uses are core code; the view creates them, and an app
may pass its own registries to `mountView`.

The names app code meets most often:

1. `createGraphModel()` and `createSyncedModel()`: the model, with history, events and
   the command API.
2. Commands (`Command`): intents such as `connect` or `moveNodes`, run with
   `model.execute`, or `view.commands.run` for editor commands by stable ID.
3. Node types and ports (`createNodeTypeRegistry`, `NodeTypeDefinition`).
4. Connection policy (`ConnectionPolicy`, `createDefaultConnectionPolicy`).
5. `mountView()`: puts a model on screen and returns the view handle.
6. Painters (`createPainterRegistries` and the presets): what nodes, ports and wires
   look like; node geometry is a separate registration.
7. Theme (`DEFAULT_THEME`, `mergeTheme`, `view.setTheme`, and the page's CSS custom
   properties, which the view reads itself).
8. Tools (`defaultToolSlots()` and the tool contract): how input becomes edits.
9. Selection (`view.selection`): belongs to the view, never to the document.

## 2. Design principles

This section answers which rules decide where a piece of code belongs.

- **One job per object.** Data lives in the model, as plain records. Layout lives in
  geometry: a node type's geometry registration says where its outline and ports are, and
  a router per connection kind says where a wire runs. The look lives in painters, which
  draw and decide nothing else. Input lives in tools. Rules live in commands and the
  policy: a command plans an edit, the [policy](../glossary.md#policy) and the validators
  decide whether it is allowed. Each is a separate registration, so changing one never
  requires touching another.
- **Node size is owned by the document.** A node's size is a field of its record, set
  when the node is created (from the node type's default) and changed among the commands
  only by `resizeNode`, which the resize tool runs on release. A view never writes a size
  it computed (from a title, a picture or a painter) into the model. The app can still
  set a size with its own patch or by loading a graph.
- **Styling comes in tiers.** The view's theme gives every entity its defaults; a type
  override changes one kind of entity and an entity override, keyed by ID, changes one
  entity and wins over its type. There is one table per kind of key (`nodeTypeOverrides`,
  `portTypeOverrides`, `connectionKindOverrides`, `nodeOverrides`, `portOverrides`,
  `connectionOverrides`), so names never collide across kinds, and a port takes its node's
  style before its own, so it follows a node that sets its own colours. Finer values the
  theme leaves unset are derived from its core ones, after the overrides. Groups pick a named style from `groupStyles` by their
  `style` key instead. The theme is layered: the built-in default, then the CSS custom
  properties of the page (design tokens, so an app's own design system and its light and
  dark modes reach the canvas), then what code sets, which wins. The theme belongs to the view, so two views of one model can look
  different, and nothing about style is in the document except a group's `style` key.
- **Stable identity.** Entities are addressed by opaque IDs, never by array index, label
  or position, and a deleted ID is never handed out again.
- **Deterministic order.** Painting, picking ties and saved files never depend on the
  order in which a `Map` or an object happens to iterate.

## 3. What the model stores

This section answers what is in the [graph](../glossary.md#graph) and what is deliberately
left out.

Four kinds of records, all plain immutable objects (`src/core/data/model/records.ts`):

```
NodeRecord        id, type, position, size, rotation (quarter turns), mirrored, z,
                  ports (ordered list of PortIds), title?, status?, payload, capabilities?,
                  group?
PortRecord        id, node, type, limit, label?, name?, signature?, placement?
ConnectionRecord  id, kind, ends [{node, port}, {node, port}], route?
GroupRecord       id, title, locked, pinned, style?
```

- **`payload`** is the app's data. The library stores it and never interprets it.
  It must be JSON-compatible.
- **`status`** is a node's health, `{ level: "error" | "warning", message? }`, saved and
  undone like any field. The default view draws it as a border; what is shown for it is the
  view's decoration policy's choice. Progress and processing state are the app's, outside the
  model.
- **`type`** is what the default connection policy compares, for example `"hydraulic"`
  or `"signal"`; it also picks the port's look, and `kindFromSharedType` can name a wire's kind
  from it.
- **`signature`** on a port is the app's description of it: any JSON value, such as
  `"plus"` or `{ "end": "plus", "domain": "electrical" }`. The library stores, copies and
  restores it and never reads inside; the app's rules (`compatible` on the default policy,
  a geometry of its own) read it. A port has no direction, and a port without a limit is
  unlimited. **`name`** names a pin within its node (`findPort` looks it up).
- **`placement`** on a port is a point on the node, as fractions of the body box, with an
  optional orientation in degrees; without one the node's geometry places the port.
- **`ends`** on a connection are its two endpoints in the order drawn. The order has no
  meaning: the default policy and the router answer the same for either order.
- **`ports` on the node** is the order in which ports are shown. Reordering ports changes
  this list only; connections still point at the same port IDs.
- **`route`** holds the segments a user pinned on an orthogonal wire; without it the
  router chooses the whole path.
- **`z`** is the paint-order key. Ties are broken by insertion sequence, so the order is
  always deterministic.

What the model deliberately does **not** store: hover, the current drag preview,
cached geometry, rendered bitmaps, the selection and the viewport. Those live in views,
and only the selection and the viewport can be saved, in a
[document](../glossary.md#document), when the app asks for them.

### Groups

This answers why groups are records in the model and how membership is stored. A group
is a frame around some nodes. It changes nothing about ports or connections.
Three choices shape how it is stored:

- **Groups live in the model, not in the view.** One backend can serve many clients, so
  a group travels the same road as every other edit: it is a record, changing it is a
  patch, the adapter (and, for a synced model, the backend) accepts or refuses that patch,
  undo is the inverse patch, and every view of the model shows the same groups.
- **Membership is a field of the node** (`group`), not a list on the group. A node is
  therefore in at most one group by construction, deleting a node takes its membership
  with it, and two clients adding different nodes to one group change different records
  instead of fighting over one list. `reader.groupMembers(id)` reads an index, in node
  insertion order.
- **A group stores no rectangle.** Its frame is computed from its members
  ([section 6](#6-how-things-get-drawn)). A frame needs at least one member, so a group
  never exists empty: the patch that takes the last member away removes the group too,
  and the model rejects a patch that would leave an empty group or a node naming a
  missing group.

The group commands, the lock and the pin are described in the
[groups guide](../guides/groups.md#2-commands).

### Identity

This answers how entities are named and why a name is never reused. IDs are opaque strings. The default generator mints `n1, n2, …` for nodes, `p1, …` for
ports, `c1, …` for connections and `g1, …` for groups. Its state, the *ID counters*, is saved
with the document, so a deleted `n7` is never handed out again, even after save and
reload. An app can plug in its own generator (UUIDs, IDs from the backend). The library
never parses or sorts IDs it did not mint.

## 4. How an edit flows

This section answers what happens between a gesture or an API call and a changed graph.
Every change to the graph (a drag, a menu action, an API call, an undo) goes through one
pipeline:

```mermaid
sequenceDiagram
  participant C as Caller (tool, menu, API)
  participant P as Planner
  participant A as Adapter
  participant S as Graph state
  participant V as Views / history
  C->>P: command {kind: "deleteEntities", nodes: [n3]}
  P->>P: ask policy and permissions
  P-->>C: patch: - node n3, - connection c5, - connection c8
  C->>A: submit(patch, operationId, baseRevision)
  A->>A: validate the whole patch
  alt valid
    A->>S: apply in one batch
    S-->>A: consistent again
    A->>V: one "change" event, inverse patch to history
    A-->>C: { ok: true, changed IDs }
  else invalid or stale
    A-->>C: { ok: false, rejection: { code, message, entities } }
    Note over S: nothing changed
  end
```

- **[Commands](../glossary.md#command)** describe intent. A *planner* expands the intent into
  a complete patch. "Delete node" must also delete its connections; "connect" must ask the
  connection policy first.
- **[Patches](../glossary.md#patch)** are the core primitive. Each operation records the old
  and new value, so the inverse patch is mechanical, and a stale update (the old value no
  longer matches) is rejected as a conflict instead of overwriting someone else's edit.
- **Atomicity**: the whole patch is validated *before* anything changes. Then it lands in
  one batch. Observers are notified once, after the graph is consistent again; nobody ever
  sees a connection pointing at a deleted node.
- **Results, not exceptions**: a rejected edit returns
  `{ ok: false, rejection: { code, message, entities } }`. Exceptions (`MisuseError`) are
  reserved for programmer mistakes, like calling an API in a state where it can never
  succeed.
- **One gesture = one history entry**. Dragging a node through 200 pointer moves
  produces one patch on release; the intermediate positions are a local preview.

The [using-the-model guide](../guides/using-the-model.md#8-the-patch-underneath) shows patches
with code.

## 5. Who decides: adapters, confirmed and displayed state

This section answers who decides whether an edit is kept, and what the view shows while
that is not yet known.

The library **always** keeps its own indexed copy of the graph, read through the
[reader](../glossary.md#reader) and used for painting, picking and routing. A frame never
waits on a backend. *Who decides whether an edit is kept* is a separate question,
answered by the [adapter](../glossary.md#adapter):

```mermaid
flowchart LR
  ui["View or app code"] -- command --> model["Model<br/>plans a patch"]
  model -- "submit(patch, operationId, baseRevision)" --> adapter{Adapter}
  adapter --- local["Local adapter:<br/>accepts at once, keeps undo"]
  adapter --- synced["Synced model's adapter:<br/>displayed = confirmed + pending edits"]
  synced -- "onSubmit(submission)" --> app["App code"]
  app -- "answer, or syncGraph(graph, revision)" --> synced
  adapter -- "keeps current" --> read["Reader + indexes<br/>(displayed state)"]
  read -- synchronous reads --> view["View: paint, pick, route"]
```

- **Local adapter**: the in-memory document of a [local model](../glossary.md#local-model)
  (`createGraphModel()`). It accepts synchronously and keeps the undo stack. This is what
  you get with no configuration.
- **The synced model's adapter** (`createSyncedModel()`, `src/core/io/sync/`): the backend
  decides. The adapter keeps the [confirmed state](../glossary.md#confirmed-state) (the last
  sync plus the edits the backend accepted since) apart from the
  [displayed state](../glossary.md#displayed-state), which is the confirmed state plus the
  [pending edits](../glossary.md#pending-edit) that still apply. A
  [sync](../glossary.md#sync) is diffed against what is shown, so selection, gestures and
  pending edits survive it; the pending edits are applied again on top, and one that no
  longer applies is marked conflicted. Each edit goes to the app's `onSubmit` in commit
  order without waiting for earlier answers, and settles as accepted, rejected or unknown
  (it is never sent again). History is kept by the model or by the backend. Node creation
  can be left to the backend, which names the node and its ports; connections are always
  named by the model, with an ID generator the app supplies. `decodeIntents` turns a
  submission into named intents (move, connect, reconnect, ...) for the app's calls to the
  backend. The [synced-model guide](../guides/synced-model.md) walks through all of it.
- **Several users**: the backend decides. The library contains no merge logic: other
  users' edits arrive in a sync as external changes, never enter the local user's undo,
  and the local pending edits are applied again on top of them. Presence (other users'
  cursors and selections) is drawn on the interaction layer from data the app supplies
  (`view.setPresence`).

## 6. How things get drawn

This section answers how a model becomes pixels: geometry, routing, picking, layers and
images. The [view guide](../guides/view.md) shows each part with code.

Geometry, routing, picking and the spatial index live in core. The Canvas2D view that uses
them, with its painters, layers and image cache, lives in `src/view`.
`mountView(container, { model, ... })` returns a handle; the view builds its own geometry
scene over the model, subscribes to committed changes, and repaints the layers they mark
dirty.

### Geometry and painters are separate

This answers why the shape of a node and its look are two registrations. For each node
type:

- **Geometry** (core): outline, hit shape, body, painted and hit bounds, and port anchors
  with their outward direction (a unit normal and an orientation in degrees), all in node-local coordinates. One transform (mirror, then
  quarter-turn, then translate) maps them to the world, and painting, picking and anchors
  all use that same transform. A rotated symbol therefore cannot have a port drawn in one
  place and clickable in another.
- **Painter** (view): an object with `paint(ctx, input)` that draws into a Canvas2D
  context already transformed to the node's local space. The input carries the node
  record, its body bounds, the resolved style, the level-of-detail policy, an asset
  drawer, and the visual state (selected, hovered, unconfirmed, blocked).
  Port glyph painters (keyed by port type), connection painters (keyed by connection
  kind), the group frame painter and the background are separate slots. An unregistered
  key falls back to a placeholder, a dot or a plain path.

Two presets ship: an **image-symbol node** (an SVG or raster picture with ports anywhere
on its outline) and a **card node** (title bar, rows of ports).

### Routing is its own registration

This answers where a wire's path comes from. The path is computed once, in core, by a
**router** chosen per connection kind from a router registry (straight, Bezier, or
orthogonal with optional rounded corners), and kept in the geometry scene. Painting,
picking and culling (skipping what is off screen) all read that one path, so a rounded orthogonal corner is hit exactly
where it is drawn. Changing a kind's router recomputes only that kind's paths and is not
an edit. The orthogonal router picks from a fixed list of candidate shapes checked
against the two endpoint nodes only, so it stays a function of the two ends; other nodes
are not obstacles. A user can pin segments of an orthogonal wire with a route editor;
the pins are stored in the connection's `route`. See [geometry](../reference/geometry.md#routing).

### Finding what is under the pointer

This answers how a press finds its node, port or wire. Picking is pure geometry in core,
never "read the pixel under the cursor":

1. **Broad phase**: an in-house dynamic bounding-box tree (`createAabbTree`) returns the
   few items whose bounding boxes contain the point. A wire is indexed as several pieces
   that follow the curve, not as one big box, so a long wire is returned only near its
   stroke.
2. **Narrow phase**: an exact test against each candidate's shape, or the distance to the
   nearby pieces of a path, with screen-space tolerances, so a thin wire stays as easy to
   hit at 10% zoom as at 400%. Below a zoom threshold ports are hidden and not picked.
3. Results come back in a deterministic order (topmost first, ties by sequence).

The same index answers "what is inside the viewport?" for culling. The view exposes this
as `view.pick(clientX, clientY)` and `view.clientToWorld(...)`. See
[geometry](../reference/geometry.md#picking).

### Stacked canvases, redrawn only when dirty

This answers what is painted where, and when.

```mermaid
flowchart TB
  overlay["DOM overlay (top)<br/>focused editors, menus, tooltips"]
  interaction["interaction canvas<br/>drag ghosts, marquee, highlights, presence<br/><i>repaints when invalidated</i>"]
  scene["scene canvas<br/>group frames, connections, nodes, port glyphs<br/><i>repaints on model edits, pan, zoom, theme, assets</i>"]
  background["background canvas (bottom)<br/>grid<br/><i>repaints on pan, zoom, theme</i>"]
  overlay ~~~ interaction ~~~ scene ~~~ background
```

Each layer repaints only when marked dirty, at most once per animation frame. When
nothing changes, nothing runs: there is no render loop while idle. A tool preview repaints
the interaction layer, not the thousands of nodes underneath. Each canvas's pixel buffer
follows the container's size in device pixels, capped in area, and is resized and
repainted at once when the container or the pixel ratio changes. The scene layer asks the
geometry scene for the items in the visible rectangle (culling), paints them in the
configured z-order, and then always draws the decorations the view's decoration policy chose
for each entity and the library's own marks (selection, the padlock), whatever a painter did.
Which way a connection runs is the model's: a connection direction policy, an option of the
model, works it out from the connection's ports and nodes and is never stored.

Painters are app code, so the view does not trust them. Every call is isolated: the
canvas state is restored after a painter that throws, the rest of the frame paints, each
layer starts from a reset context, and the error is reported through the view's
`paint-error` event. A painter that threw is not called again for that entity until the
entity, the painter or the theme changes; the entity shows an error state meanwhile.
Without this, one bad painter would leave a clip or a transform in place for every later
frame.

Level of detail is a theme decision by zoom: painters are told to drop titles and labels
when zoomed out, ports disappear below `lodHidePortsBelow`, and below `lodOverviewBelow`
the scene layer draws nodes and wires itself in a few style batches, calling no painters.
An opt-in `gestureBitmap` mount option reuses the last frame as a picture during pans and
zooms of large visible sets. The [view guide](../guides/view.md#7-level-of-detail) explains
the trade-offs.

### Images

This answers how pictures are drawn fast and safely. SVG symbols are screened for unsafe
content, then rasterized into `ImageBitmap`s once per zoom bucket (power-of-two multiples,
1/8× to 16×, of the picture's own size, chosen from zoom × device pixel ratio) and copied
each frame. When zoom crosses into a new bucket, the nearest cached bitmap is drawn while
a sharp one is prepared in the background. Least-recently-used bitmaps are evicted under a
byte budget, except what the last two frames drew. Raster images (PNG, WebP) use the same
service. The library never fetches anything by itself: the app supplies a resolver, and a
failed picture shows a placeholder while the node keeps its geometry. See
[assets](../guides/view.md#5-assets-pictures-without-the-library-fetching-anything).

## 7. Interaction tools

This section answers how pointer and keyboard input become edits, and why tools can be
tested without a browser.

Each tool (pan, resize, connect, route edit, reconnect, group frame, select and move,
empty-canvas pan, marquee, plus wheel zoom) is an explicit state machine;
[interaction](../reference/interaction.md) lists the gestures, commands and keymap. The move tool, for
example, simplified:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> pressed: pointer down on a node
  pressed --> idle: pointer up (it was a click)
  pressed --> dragging: moved past the drag threshold
  dragging --> dragging: pointer move (preview only)
  dragging --> idle: pointer up → submit one move patch
  dragging --> idle: Escape / lost capture / node deleted → cancel, graph untouched
```

In code it is a discriminated union of states plus a pure transition function:

```ts
type MoveState =
  | { kind: "idle" }
  | { kind: "pressed"; start: Point; nodes: NodeId[] }   // below the drag threshold
  | { kind: "dragging"; start: Point; nodes: NodeId[]; delta: Vec2 };

transition(state, input, context) → { state, effects }   // no DOM inside
```

Only `src/view/interact/input/` (and the context-menu input beside it, below) touches DOM
events and translates them into tool inputs, so tools can be tested in Node. Escape, lost
pointer capture, blur, or the dragged node being deleted by someone else all lead to a
well-defined cancel that leaves the graph untouched.

Tools are timeless, so **auto-pan** is not inside them. A tool only says which of its
states want it (`autoPans(state)`: the dragging states of move, connect, reconnect,
resize, route edit and marquee). A DOM-free auto-pan driver in `interact/input/` runs
beside the frame scheduler, not inside it: after every routed input it asks the router,
and while a drag sits in an edge band it requests one animation frame at a time from the
same frame clock, pans the viewport and replays the last pointer-move so the tool's
preview follows. When the gesture ends the next routed input cancels the pending frame.
The scheduler keeps its simple guarantee (one frame per batch of dirty layers, never a
loop), and the driver's own guarantee (no frame once nothing pans) is tested on its own.

```mermaid
flowchart LR
  dom["dom-input<br/>(interact/input)"] -- "ToolInput" --> router["tool router<br/>(interact/tools)"]
  router -- "autoPanning()" --> driver["auto-pan driver<br/>(interact/input)"]
  dom -- "update(input) after each route" --> driver
  driver -- "request / cancel one frame" --> clock["FrameClock<br/>(platform)"]
  clock -- "tick" --> driver
  driver -- "panBy(-v·dt)" --> viewport["viewport state<br/>(platform)"]
  driver -- "replayed pointer-move" --> router
  viewport -- "markDirty" --> scheduler["frame scheduler<br/>(platform)"]
  scheduler -- "request a frame when dirty" --> clock
```

Every arrow points from a module to one in its own layer or below (`interact` uses
`platform`), or is a callback the mount wiring passes down.

**The context menu** sits beside the DOM input adapter, not inside it or the router. It
is not a tool: a right press is a press no tool accepts, and the result is an event with a
position, not a command. `interact/context-menu/context-menu-input.ts` listens on the same
root for `contextmenu`, the press (to know whether it is still below its drag threshold),
the touch long-press timer and the menu key. The decisions are pure functions next to it
(`context-target.ts`: target from the ordered hits, the select-on-open rule and keyboard
placement; `long-press.ts`: the touch state machine), so they run in Node like the tools.
The only thing it asks of the DOM input adapter is `cancelGesture("context-menu")` for a
press that has not started dragging. The mount file `view-context-menu.ts` owns the typed
emitter behind `view.on` and attaches the input once `view-editing.ts` has built the
router; with no listener registered the input does nothing at all, so the browser's own
menu keeps working. The library draws no menu: the app builds it in the overlay and runs
registered commands.

```mermaid
flowchart LR
  dom["contextmenu, pointer,<br/>keydown (root)"] --> cmi["context-menu input<br/>(interact/context-menu)"]
  cmi -- "pure: target, select-on-open,<br/>long-press step, keyboard placement" --> logic["context-target.ts,<br/>long-press.ts"]
  cmi -- "cancelGesture(reason)" --> input["DOM input adapter<br/>(interact/input)"]
  input --> router["tool router<br/>(interact/tools)"]
  cmi -- "apply(change)" --> sel["selection model<br/>(interact/selection)"]
  cmi -- "emit callback" --> hook["view-context-menu.ts<br/>(mount): view.on"]
  hook --> app["app listener: menu in the overlay,<br/>view.commands.run(id)"]
```

**A pending connection choice** lives beside the router too, not in it. When the policy
offers several alternatives for the port a connection is dropped on, the connect tool ends
its gesture with a `choose` effect instead of a commit, and a small DOM-free controller
(`interact/choice/connection-choice.ts`) asks the app's async chooser and waits. The
router's unit is "a pointer that is down"; a choice has no pointer, and keeping the tool
busy after the release would bend the router's invariants (the active pointer, capture
release, auto-pan, no shortcuts during a gesture) for every tool. The controller has two
states, idle and pending with a token and an `AbortController`: an answer counts only
while its token is current, choosing commits one `connect` naming the policy's key through
the same command path as tool commits, and every other exit aborts the signal and commits
nothing. The mount file `view-connection-choice.ts` adds the capture-phase Escape and
press listeners and the model's removal and reset events. The picker itself is the app's,
shown in the overlay.

```mermaid
flowchart LR
  tool["connect tool<br/>(interact/tools)"] -- "choose effect<br/>(source, target, alternatives)" --> runner["effect runner<br/>(interact/input)"]
  runner -- "choose callback" --> wiring["view-connection-choice.ts<br/>(mount)"]
  wiring --> ctrl["choice controller<br/>(interact/choice)"]
  ctrl -- "request + AbortSignal" --> chooser["app's chooser<br/>(picker in the overlay)"]
  chooser -- "key or undefined" --> ctrl
  ctrl -- "commit callback:<br/>connect {choice}" --> model["editable model<br/>(core, via index.ts)"]
  dom["Escape, press, removal, reset"] --> wiring
```

## 8. Code map

This section answers where each part lives in the source tree, and which folder may
import which.

The source tree is grouped by layer, lowest first. A module may import from its own layer
and from any layer below it, never from above. `src/architecture.test.ts` holds the same
table and fails on a wrong-way import, on a runtime import cycle between files, and on
view code reaching core other than through `src/core/index.ts`.

```
src/core/                                                    (@paceholder/nodeeditor-js)
  base/       result.ts, revision.ts, ids/
                                 Result, Rejection, MisuseError; Revision;
                                 branded IDs, counter generator
  data/       model/             records, validation, graph structure, indexes, reader,
                                 frozen state, node frame, route constraints
              node-types/        node type registry, diagnostics
              patch/             patches: apply, invert, integrity, validators
  edit/       policy/            connection policy, verdict cache, connection
                                 direction policy
              capabilities/      permissions
              commands/          command planners, size limits
              adapter/ events/   adapter contract, local adapter,
              history/           change events, undo/redo
              intents/           submission intent decoder,
                                 delegated creation intents
  space/      geometry/          transforms, shapes, node geometry,
                                 paths (line, cubic, polyline), group frames
              routing/           routers, router registry,
                                 orthogonal candidates and pinned segments
              spatial-index/     AABB tree
              scene/             geometry scene and picking
  io/         snapshot/          JSON graph shape, validator, diff,
                                 versioned document save/load
              fragment/          clipboard fragments: extract, envelope text,
                                 paste/duplicate planners
              sync/              the synced model's adapter: pending edits,
                                 sync and rebase, settling, history,
                                 delegated creation
  graph-model.ts                 createGraphModel facade
  synced-model.ts                createSyncedModel facade
  index.ts                       public entry
src/view/                                             (@paceholder/nodeeditor-js/view)
  platform/   dom/               layer stack, container metrics, backing size
              frame-scheduler.ts, viewport-state.ts, model-binding.ts,
              render-stats.ts, zoom-limits.ts, pending-state.ts
  render/     primitives/        grid, path tracing, placeholder, icons, paint frame
              theme/             theme tokens, style resolution, reading the page's CSS
              assets/            asset service, SVG screening,
                                 zoom buckets, bitmap cache
              registries/        painter contracts and registries, route editor
                                 registry, fallbacks
              presets/           image-symbol, card, group frame, port glyph and
                                 connection painters
              decorations/       decoration policy contract, per-entity cache,
                                 anchors and stacking, status border and arrow
              paint/             background, scene and interaction layers, level
                                 of detail, overview, gesture bitmap, previews,
                                 painter faults
  interact/   selection/         selection model
              tools/             tool contract, router, tools
              input/             DOM input adapter, key input, touch pinch,
                                 effect runner, auto-pan driver, view events
              context-menu/      context-menu input, target and
                                 selection rule, touch long-press
              choice/            connection chooser types, options,
                                 pending-choice controller
              commands/          command registry, keymap, view commands
              clipboard/         clipboard service, native-event bridge,
                                 paste placement
              hover/             hover tracker
              lock/              view lock
              route-edit/        orthogonal segment editor
              verdicts/          driver for connection verdicts the app supplies
              overlay/           DOM overlay, group title editor, presence
  view-types.ts, view-editing.ts, view-context-menu.ts,
  view-connection-choice.ts, mount-view.ts
  index.ts                       what an app needs (@paceholder/nodeeditor-js/view)
  advanced.ts                    building blocks (@paceholder/nodeeditor-js/view/advanced)
src/react/                       provider, mount component, hooks,
                                 node overlay, view controls
src/dataflow/                    signature, port helpers, rule, policy, card,
                                 readers (@paceholder/nodeeditor-js/dataflow)
```

How the layers depend on each other. An arrow means "may be imported by", and the test
checks it against the import statements. `space` and `io` are siblings: neither imports
the other. Inside a layer, folders may import each other as long as no runtime import
cycle between files appears.

```mermaid
flowchart BT
  subgraph core["src/core (@paceholder/nodeeditor-js)"]
    base["base/<br/>result, revision, ids"] --> data["data/<br/>model, node-types, patch"]
    data --> edit["edit/<br/>policy, capabilities, commands,<br/>history, adapter, events, intents"]
    edit --> space["space/<br/>geometry, routing,<br/>spatial-index, scene"]
    edit --> io["io/<br/>snapshot, fragment, sync"]
    space & io --> facade["graph-model.ts, synced-model.ts,<br/>index.ts"]
  end
  subgraph view["src/view"]
    platform["platform/<br/>dom, frame scheduler, viewport,<br/>model binding, render stats"] --> render["render/<br/>primitives, theme, assets,<br/>registries, presets, paint"]
    render --> interact["interact/<br/>selection, tools, input, context-menu, choice,<br/>commands, clipboard, hover, lock, route-edit,<br/>verdicts, overlay"]
    interact --> mount["view-types.ts, view-editing.ts, view-context-menu.ts,<br/>view-connection-choice.ts, mount-view.ts"]
    mount --> entries["index.ts (view)<br/>advanced.ts (view/advanced)"]
  end
  facade -- "only through src/core/index.ts" --> platform
  facade -- "only through src/core/index.ts" --> dataflow["src/dataflow"]
  entries --> react["src/react"]
```

Things worth knowing about the layers, none of them a cycle between files:

- `edit/` is one layer because its folders lean on each other: `adapter/` creates the
  event hub and the local history, and `events/` and `history/` import back from
  `adapter/types.ts`, but only the type `HistoryState`. `Revision` and `OperationId`
  live in `base/`, because the reader, the adapter and the events all need them.
  `space/scene` listens to model changes, which is why `space/` sits above `edit/`.
  Inside `space/`, `routing/` imports `geometry/` (the polyline and Bezier builders) and
  `scene/` imports both; `geometry/` imports neither.
- Inside `render/`, `primitives/` holds the drawing helpers that registries, presets and
  paint layers share (`paintGrid`, `tracePath`, the placeholder painter, the padlock and
  pin icons of `icons.ts`, and the paint frame with `setMatrix`), so those three do not
  import each other at runtime. The preview data shapes (`ToolPreview` and the connect
  candidate types) live in `paint/previews/preview-types.ts`, and
  `interact/tools/tool-types.ts` re-exports them, so rendering never imports interaction.
- `interact/commands/` imports `capabilityProbe` from `interact/tools/`, and
  `interact/overlay/` paints presence through `render/paint/`. Both follow the layer
  order.
- `core/data/model/node-frame.ts` holds the quarter-turn and mirror map of the node
  frame (`frameVector`, `frameVectorInverse`, `anchoredPosition`, `mirroredRotation`).
  The `resizeNode` and `mirrorNodes` planners and the capability validator's compound
  rule (`edit/capabilities/compound-fields.ts`) need it, and `edit/` may not import
  `space/`, where `node-transform.ts` builds the full affine matrix. So the linear part
  lives one layer lower, and a test in `space/geometry/` asserts that both agree for all
  eight rotation and mirror states. The view's resize tool uses the exported
  `anchoredPosition`, so preview and commit run the same arithmetic.
- `paste` and `duplicate` are `Command` kinds declared in `edit/commands/`, but their
  planners need the snapshot validator, records mapping and codecs from `io/`. Rather
  than import upward, `PlanContext` has an optional `fragments: FragmentPlanners` slot
  (an interface declared in `edit/`). The facade, which may import everything below it,
  fills the slot with the planners from `io/fragment/`; without it `planCommand` rejects
  both kinds with `unsupported-command`. `io/fragment/` computes paste bounds from the
  snapshot entries itself, so it never imports its sibling `space/`.

```mermaid
flowchart BT
  types["edit/commands/types.ts<br/>Command, PlanContext,<br/>FragmentPlanners (interface)"]
  plan["edit/commands/plan.ts<br/>planCommand: paste and duplicate<br/>call ctx.fragments"]
  frag["io/fragment/<br/>extract, fragment-text, remap,<br/>plan-paste, plan-external"]
  snap["io/snapshot/<br/>validateSnapshot, records, codecs"]
  facade["graph-model.ts<br/>createFragmentPlanners() into<br/>the command environment"]
  types --> plan
  types --> frag
  snap --> frag
  plan --> facade
  frag --> facade
```

Test-support files (fixtures, harnesses, builders) may reach across layers, and the test
lists each of them; for example `view/test-support/tool-harness.ts` imports
`core/space/scene/scene-fixtures.ts`. Production code never imports a test-support file.

A reading order for the code itself: `base/result.ts` → `base/ids/ids.ts` →
`base/ids/id-generator.ts` → `data/model/records.ts` → `data/model/graph-structure.ts` →
`data/model/reader.ts`. The [core-model guide](../guides/core-model.md) walks through them
with examples.

Previous: [Glossary](../glossary.md) | Next: [The layers](layers.md)
