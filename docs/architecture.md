# Architecture

This document explains how nodeeditor-js is put together and why. It is written for
contributors, and for anyone who knows QtNodes (the C++/Qt predecessor) and wants to
map familiar ideas onto this code base.

Requirements live in `openspec/specs/` and are referenced here by their titles (Stable identities,
`the rule that patches are the core change primitive`, ...). Planned work lives in `openspec/changes/`. Where this document
describes something not implemented yet, it says **(planned)** and names the change.

## Where the code runs

The words below are defined in the [glossary](glossary.md).

The whole library runs in the page, next to your [app code](glossary.md#app-app-code). It
never opens a network connection. When the real document lives in a
[backend](glossary.md#backend) (a server, a database, or another program), your app code is
the only code that talks to it. The chain is always the same, in this order:

**backend → app code → [synced model](glossary.md#synced-model) → [view](glossary.md#view)**

With a [local model](glossary.md#local-model) there is no backend: the model keeps the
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

### The two directions

Data crosses between your app code and a synced model in two directions:

- **In**: the app code reads the backend's graph and calls `model.syncGraph(graph, revision)`.
  The model works out what differs from what it shows and applies only that, as one change.
  The graph has the JSON shape of [format.md](format.md); `revision` is the backend's own
  token for that version, so an older read that arrives late is ignored.
- **Out**: each edit the user makes is shown at once, then handed to the app's `onSubmit`
  callback. The app code sends it to the backend and answers with the backend's verdict:
  by returning it from `onSubmit`, or later with `model.settle(operationId, answer)`. The
  answer is `accepted`, `rejected` (with a rejection) or `unknown`.

```mermaid
flowchart LR
  backend[("Backend")]
  app["App code"]
  model["Synced model"]
  view["View"]
  backend -- "in: the stored graph" --> app
  app -- "in: syncGraph(graph, revision)" --> model
  model -- "shows" --> view
  view -- "user edits, as commands" --> model
  model -- "out: onSubmit(submission)" --> app
  app -- "out: the edit" --> backend
  backend -.->|"out: stored or refused"| app
  app -.->|"out: the answer (returned, or settle)"| model
```

The model never calls the backend and the backend never calls the model. The view only
talks to the model: it reads the displayed state and runs commands.

### A drag on a local model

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
The full rules are in [guide-host-authority.md](guide-host-authority.md).

## 1. The big picture

```mermaid
flowchart TB
  react["<b>@paceholder/nodeeditor-js/react</b><br/>provider, mount component, hooks, node overlay, view controls<br/><i>React peer dependency</i>"]
  view["<b>@paceholder/nodeeditor-js/view</b><br/>Canvas2D layers, painters, assets, overlays, tools, DOM input<br/>building blocks: <b>@paceholder/nodeeditor-js/view/advanced</b><br/><i>browser, only after mountView()</i>"]
  core["<b>@paceholder/nodeeditor-js</b> (core)<br/>records, IDs, patches, history, commands,<br/>policy, snapshot, geometry, spatial index<br/><i>headless: runs in Node</i>"]
  react -- depends on --> view
  view -- depends on --> core
```

One npm package, three entry points. The rules that keep the layers honest are release
gates, not style preferences:

- **Core is headless**. It never touches the DOM, `window`, Canvas, or React.
  `npm run typecheck` compiles `src/core` with no DOM type definitions, so a stray
  `document` reference fails the build.
- **Nothing happens at import time**. Importing the view during server-side
  rendering is safe; browser work starts in `mountView()`.
- **Views never own data.** Everything a view shows is derived from the model and can be
  rebuilt from it.

## 2. QtNodes → nodeeditor-js

| QtNodes                                   | nodeeditor-js                                                     | Why it differs |
| ----------------------------------------- | ----------------------------------------------------------------- | -------------- |
| `AbstractGraphModel` (virtual base class) | `GraphReader` (read) + `ModelAdapter` (write authority)           | Hosts plug in an adapter; nobody inherits a base class. |
| `nodeData(id, NodeRole)` → `QVariant`     | Typed records: `NodeRecord`, `PortRecord`, `ConnectionRecord`     | No role enum, no variant unboxing; the compiler checks fields. |
| `NodeId` = `unsigned int`                 | Opaque branded strings (`"n12"`, or a host's UUID)                | Hosts can use their own database IDs. |
| `ConnectionId{out node, out port index, in node, in port index}` | `ConnectionRecord` with its own ID and `{node, port}` endpoints | Port *indices* shift when ports are inserted; port *IDs* never do. |
| `PortType::In / Out`                      | `direction: "input" \| "output" \| "undirected"`                  | Undirected ports have no direction; the policy decides what may connect. |
| `QUndoCommand` subclasses                 | **Patches**: plain data `+ add / - remove / ~ update`             | Undo is "apply the inverse patch"; the same patch feeds views and servers. |
| `QUndoStack`                              | Local history, or the host's history behind an external adapter   | A server can own undo without a second stack in the browser. |
| `QGraphicsScene` + BSP index              | Geometry scene + in-house spatial index (core)                    | Picking and culling are testable without a browser. |
| `QGraphicsView`                           | `mountView()`: stacked `<canvas>` layers                          | Drawing thousands of DOM elements is too slow. |
| Cubic built in `ConnectionPainter` / `ConnectionGraphicsObject` | Route registry per connection kind: straight, Bezier or orthogonal routers (core) | The path is a registration of its own, computed headlessly and shared by painting, picking and culling. |
| `NodeGeometry` / `AbstractNodePainter`    | Separate geometry and painter registrations per node type         | Change the look without touching hit-testing, and vice versa. |
| `NodeDelegateModelRegistry`               | Node type registry (`createNodeTypeRegistry`)                     | Model-level only: label, size, ports. Looks are registered separately. |
| `NodeGroup` owned by `BasicGraphicsScene` | `GroupRecord` in the model, membership as `NodeRecord.group`      | Group edits are patches: undoable, sent to the host, the same in every client. |
| `QGraphicsItem::DeviceCoordinateCache`    | Zoom-bucketed `ImageBitmap` cache for SVG/raster symbols (`createAssetService`) | Same idea: rasterize once, copy every frame. |

### Size, and what Qt gave QtNodes for free

Source without tests: QtNodes (`src/` and `include/`) is 60 files and about 8.0k lines;
nodeeditor-js (`src/`, without tests and the test-support files that
`src/architecture.test.ts` lists) is 167 files and about 17.5k lines, in eight layer
folders (five in core, three in view) plus the core facade and the view mount files.
Files here are kept small on purpose (100–300 lines), which inflates the file count, but
the line count is still more than twice as large. Most of the difference is
code that Qt (`QGraphicsView`, `QGraphicsScene`, `QUndoStack`) provides and the browser
does not:

| Qt provides                                         | Here                                                  |
| --------------------------------------------------- | ----------------------------------------------------- |
| BSP item index, `items(rect)`, `itemAt()`           | AABB tree, geometry scene, picking (`src/core/space/spatial-index`, `src/core/space/scene`) |
| `update()` coalescing, exposed-region repaint       | Frame scheduler and per-layer dirty flags             |
| Item mouse events, grabber item, `QDrag`            | DOM input adapter, tool router, tool state machines   |
| `devicePixelRatio` handled by the paint device      | Backing-store sizing, pixel-ratio changes, device matrix |
| `QUndoStack`                                        | Local history over inverse patches                    |

The rest is what QtNodes does not do at all: patches with operation IDs and base revisions
so that a server can be the authority, validated snapshot loading with versioned
documents, connection policy outcomes beyond yes/no (reason, choice, pending), and
routing per connection kind, including orthogonal routes.

The concepts a host actually uses are few:

1. `createGraphModel()`: the model, with history, events and the command API.
2. Commands (`Command`): intents such as `connect` or `moveNodes`, run with
   `model.execute`, or `view.commands.run` for editor commands by stable ID.
3. The model adapter (`ModelAdapter`): who decides whether an edit is accepted.
4. Node types and ports (`createNodeTypeRegistry`, `NodeTypeDefinition`).
5. Connection policy (`ConnectionPolicy`, `createDefaultConnectionPolicy`).
6. `mountView()`: puts a model on screen and returns the view handle.
7. Painters (`createPainterRegistries` and the presets): what nodes, ports and wires
   look like; node geometry is a separate registration.
8. Theme (`DEFAULT_THEME`, `mergeTheme`, `view.setTheme`).
9. Tools (`defaultToolSlots()` and the tool contract): how input becomes edits.
10. Selection (`view.selection`): view-local, never in the document.

Status: `createGraphModel()` wires in the local adapter; `createSyncedModel()` wires in
the external adapter in snapshot mode, for a host that owns the document. Revisioned
synchronization is **(planned: Slice D)**, see section 5.

## 3. What the model stores

Four kinds of records, all plain immutable objects (`src/core/data/model/records.ts`):

```
NodeRecord        id, type, position, size, rotation (quarter turns), mirrored, z,
                  ports (ordered list of PortIds), title?, status?, payload, capabilities?,
                  group?
PortRecord        id, node, direction, typeKey, limit, label?, placement?
ConnectionRecord  id, kind, from {node, port}, to {node, port}
GroupRecord       id, title, locked, style?
```

- **`payload`** is the host application's data. The library stores it and never interprets it.
  It must be JSON-compatible.
- **`typeKey`** is what the default connection policy compares, for example `"hydraulic"`
  or `"signal"`.
- **`ports` on the node** is the *presentation* order. Reordering ports changes this list
  only; connections still point at the same port IDs.
- **`z`** is the paint-order key. Ties are broken by insertion sequence (`seq`), so the
  order is always deterministic.

What the model deliberately does **not** store: hover, the current drag preview,
cached geometry, rendered bitmaps. Those live in views, and they never appear in a saved
document.

### Groups

A group is a visual frame around some nodes. It changes nothing about ports or
connections. Three choices shape how it is stored:

- **Groups live in the model, not in the view.** In QtNodes a `NodeGroup` belongs to the
  graphics scene, so the graph model does not know it exists. Here one backend can serve
  many clients, so a group must travel the same road as every other edit: it is a record,
  changing it is a patch, the adapter (or the host behind it) accepts or refuses that
  patch, undo is the inverse patch, and every view of the model shows the same groups.
- **Membership is a field of the node** (`group`), not a list on the group. A node can
  therefore be in at most one group by construction, deleting a node takes its membership
  with it, and two clients adding different nodes to one group change different records
  instead of fighting over one list. `reader.groupMembers(id)` reads an index, in node
  insertion order.
- **A group stores no rectangle.** Its frame is computed from its members (section 6),
  as in QtNodes. Because a frame needs at least one member, a group never exists empty:
  the patch that takes the last member away must remove the group too, and the model
  rejects a patch that would leave an empty group or a node naming a missing group.

Commands: `groupNodes`, `ungroup`, `addToGroup`, `removeFromGroup`, `renameGroup`,
`setGroupLocked`, `setGroupPinned`. Moving a group is a `moveNodes` over its members; `moveNodes` can carry
membership changes so a drag that drops a node into a group is a single edit, and
`deleteEntities` removes a group whose members are all deleted. A **locked** group moves
only as a whole and accepts or releases no node (rejection code `group-locked`); the lock
is part of the record, so it is shared and undoable like the title. A **pin** is stored the
same way but only guards against moving by hand: the view scrolls when a pinned group is
dragged, and commands are not restricted.

### Identity

IDs are opaque strings. The default generator mints `n1, n2, …` for nodes,
`p1, …` for ports, `c1, …` for connections, `g1, …` for groups. Its state, the *cursor*, is saved with the
document, so a deleted `n7` is never handed out again, even after save and reload.
A host can plug in its own generator (UUIDs, server IDs). The library never
parses or sorts IDs it did not mint.

## 4. How an edit flows

Every change to the graph — a drag, a menu action, an API call, an undo — goes through
one pipeline:

```mermaid
sequenceDiagram
  participant C as Caller (tool, menu, API)
  participant P as Planner
  participant A as Adapter
  participant S as Store
  participant V as Views / history
  C->>P: command {kind: "delete", nodes: [n3]}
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

- **Commands** describe intent. A *planner* expands the intent into a complete patch.
  "Delete node" must also delete its connections; "connect" must ask the connection
  policy first.
- **Patches** are the core primitive. Each operation records the old and new
  value, so the inverse patch is mechanical, and a stale update (the old value no longer
  matches) is rejected as a conflict instead of overwriting someone else's edit.
- **Atomicity**: the whole patch is validated *before* anything changes. Then
  it lands in one store batch. Observers are notified once, after the graph is
  consistent again; nobody ever sees a connection pointing at a deleted node.
- **Results, not exceptions**: a rejected edit returns
  `{ ok: false, rejection: { code, message, entities } }`. Exceptions (`MisuseError`) are
  reserved for programmer mistakes, like calling an API in a state where it can never
  succeed.
- **One gesture = one history entry**. Dragging a node through 200 pointer
  moves produces one patch on release; the intermediate positions are a local preview.

## 5. Who owns the truth: read model, pending layer, adapters

The library **always** keeps its own read model: an indexed copy of the graph used for
painting, picking, and routing. A frame never waits on a server. *Who decides whether an
edit is accepted* is a separate question, answered by the adapter:

```mermaid
flowchart LR
  ui["View / API"] -- command --> pending["Pending layer<br/>(optimistic edits)"]
  pending -- "submit(patch, operationId, baseRevision)" --> adapter{Adapter}
  adapter -- "accepted / rejected" --> pending
  adapter -- "reset / changes@revision" --> read["Read model<br/>+ indexes"]
  read -- synchronous reads --> view["View: paint, pick, route"]
  pending -- overlay --> view
  adapter --- local["Local: accepts immediately, owns undo"]
  adapter --- external["External: host/server decides later, may own undo"]
```

- **Local adapter**: the included in-memory document. Accepts synchronously and keeps
  the undo stack. This is what you get with zero configuration.
- **External adapter**: the host application is the authority, for example a backend
  server. Edits show immediately in the **pending layer** (optimistic); a rejection rolls
  them back. Two modes:
  - *Snapshot mode* (implemented: `createSyncedModel`, `src/core/io/sync/`): the host
    syncs full snapshots (for example after every refetch), and the library diffs them
    against the read model, so selection, gestures and pending edits survive. The
    adapter stores the confirmed state (the last sync plus the edits the host accepted
    since) apart from the displayed read model, which is the confirmed state plus the
    pending edits that still apply; a sync rebases them, and one that no longer applies
    is marked conflicted. Each submission goes to the host's `onSubmit` in commit order
    without waiting for earlier answers, and settles as accepted, rejected or unknown
    (never resubmitted). History can be local or the host's. Node creation can be
    delegated to the host, which names the node and its ports; connections are always
    named by the client, with a generator the host supplies.
    `decodeIntents` turns a submission into named intents (move, connect, reconnect, ...)
    for the host's store calls. The walkthrough is
    [guide-host-authority.md](guide-host-authority.md).
  - *Revisioned mode* **(planned: Slice D)**: the host sends `changes@revision` and acknowledges
    operation IDs. A gap in revisions triggers resynchronization.
- **Collaboration** is server-authoritative. The library contains no merge or CRDT logic:
  other users' edits arrive as external changes, never enter the local user's undo,
  and pending local edits are re-applied on top of them. Presence (remote cursors and
  selections) is drawn on the interaction layer from data the host supplies
  (`view.setPresence`).

## 6. How things get drawn

Geometry, picking and the spatial index live in core. The Canvas2D view that uses them,
with its painters, layers and image cache, is implemented in `src/view`; see
[guide-view.md](guide-view.md) for a tutorial. `mountView(container, { model, ... })`
returns a handle; the view builds its own geometry scene over the model, subscribes to
committed changes, and repaints the layers they dirty.

### Geometry and painters are separate

For each node type, two independent registrations:

- **Geometry** (core): outline, hit shape, body/painted/hit bounds, and port anchors with
  outward normals, all in node-local coordinates. One transform (mirror → quarter-turn →
  translate) maps them to the world, and painting, picking, and anchors all use that same
  transform. Rotated symbols can't have ports that are drawn in one place and
  clickable in another.
- **Painter** (view): an object with `paint(ctx, input)` that draws into a Canvas2D context
  already transformed to the node's local space. The input carries the node record, its
  body bounds, the resolved style, the level-of-detail policy, an asset drawer, and the
  visual state (selected, hovered, unconfirmed, blocked, diagnostics). Port glyph painters (keyed by port type
  key) and connection painters (keyed by connection kind) are separate registries, as is
  the background slot. An unregistered key falls back to a placeholder, a dot, a plain path.

Two presets ship: an **image-symbol node** (an SVG or raster picture with ports anywhere
on its outline; the primary preset) and a **card node** (title bar, rows of ports).

### Routing is its own registration

QtNodes has no routing step: its connection painter computes one cubic from the two
port positions each time it paints, and the connection's shape and bounding rectangle
come from the same code. Here the path is computed once, in core, by a **router** chosen
per connection kind from a route registry (straight, Bezier, or orthogonal with optional
rounded corners), and stored in the geometry scene. Painting, picking and culling all
read that one `PathGeometry`, so a rounded orthogonal corner is hit exactly where it is
drawn. Changing a kind's router recomputes only that kind's paths and is not an edit.
The orthogonal router checks a fixed set of about fifteen candidate shapes against the
two endpoint nodes, so it stays a constant-time function of the two ends; avoiding other
nodes is a later change ([geometry.md](geometry.md)).

### Finding what is under the mouse

Picking is pure geometry in core, never "read the pixel under the cursor":

1. **Broad phase**: an in-house dynamic AABB tree (like QGraphicsScene's BSP index)
   returns the few items whose bounding boxes contain the point. A wire is indexed as
   several pieces that follow the curve, not as one big box, so a long wire is returned
   only near its stroke ([geometry.md](geometry.md)).
2. **Narrow phase**: an exact test against each candidate's shape, or the distance to the
   nearby pieces of a path, with screen-space tolerances, so a thin wire stays as easy to
   hit at 10% zoom as at 400%. Below a zoom threshold ports are hidden and not picked.
3. Results come back in a deterministic order (topmost first, ties by sequence).

The same index answers "what is inside the viewport?" for culling. The view exposes this
as `view.pick(clientX, clientY)` and `view.clientToWorld(...)`.

### Stacked canvases, redrawn only when dirty

```mermaid
flowchart TB
  overlay["DOM overlay (top)<br/>focused editors, menus, tooltips"]
  interaction["interaction canvas<br/>drag ghosts, marquee, highlights, presence<br/><i>repaints when invalidated</i>"]
  scene["scene canvas<br/>connections, nodes, port glyphs<br/><i>repaints on model edits, pan, zoom, theme, assets</i>"]
  background["background canvas (bottom)<br/>grid<br/><i>repaints on pan, zoom, theme</i>"]
  overlay ~~~ interaction ~~~ scene ~~~ background
```

Each layer repaints only when marked dirty, at most once per animation frame. When
nothing changes, nothing runs: there is no render loop while idle. A tool preview repaints
the interaction layer, not the thousands of nodes underneath. Each canvas has a backing
store of the container's device-pixel box (or `cssSize × devicePixelRatio` where the browser
does not report one), capped in area, resized and repainted at once when the container or
the pixel ratio changes. The scene layer asks the geometry scene for items in the visible
rectangle (culling), paints connections, nodes and port glyphs in the configured z-order,
and then always draws selection and diagnostic decorations, whatever a painter did.

Painters are host code. Every call is isolated: the canvas state is restored after a
painter that throws, the rest of the frame paints, each layer starts from a reset context,
and the error is reported through the view's `paint-error` event. A painter that threw is not
called again for that entity until the entity, the painter or the theme changes; the entity
shows an error state meanwhile. QtNodes has no such
guard because a throwing C++ painter ends the process anyway; in a page one bad painter
would otherwise leave a clip in place for every later frame.

Level of detail is a theme decision by zoom: painters are told to drop titles and labels
when zoomed out, ports disappear below `lodHidePortsBelow`, and below `lodOverviewBelow`
the scene layer draws nodes and wires itself in a few style batches, calling no painters.
An opt-in `gestureBitmap` mount option reuses the last frame as a picture during pans and
zooms of large visible sets, within limits on blur and uncovered area. The view guide
explains the trade-offs.

### Images

SVG symbols are screened for unsafe content, then rasterized into `ImageBitmap`s once per
zoom bucket (power-of-two multiples, 1/8× to 16×, of the picture's intrinsic size, chosen
from zoom × device pixel ratio) and copied each frame. When zoom crosses into a new
bucket, the nearest cached bitmap is drawn while a sharp one is prepared in the background.
Least-recently-used bitmaps are evicted under a byte budget, except what the last two frames
drew: a visible set larger than the budget leaves the cache over budget (and says so)
rather than resolving and rasterizing the same pictures every frame. Raster images (PNG, WebP) use
the same service. The library never fetches anything by itself: the host supplies a
resolver, and a failed asset shows a placeholder while the node keeps its geometry.

## 7. Interaction tools

Each tool (select/move, marquee, connect, resize, pan, empty-canvas pan, plus wheel zoom) is an explicit state
machine; [interaction.md](interaction.md) lists the gestures, commands and keymap. The move
tool, for example:

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> pressed: pointer down on a selected node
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
events and translates them into tool inputs. Tools can therefore be tested in Node. Escape, lost pointer capture, blur, or the dragged node being
deleted by someone else all lead to a well-defined cancel that leaves the graph untouched.

Tools are timeless, so **auto-pan** is not inside them. A tool only says which of
its states want it (`autoPans(state)`: the dragging states of move, connect, resize and
marquee). A DOM-free auto-pan driver in `interact/input/` runs beside the frame
scheduler, not inside it: after every routed input it asks the router, and while a drag
sits in an edge band it requests one animation frame at a time from the same frame clock,
pans the viewport and replays the last pointer-move so the tool's preview follows. When
the gesture ends the next routed input cancels the pending frame. The scheduler keeps its
simple guarantee (one frame per batch of dirty layers, never a loop), and the driver's
own guarantee (no frame once nothing pans) is tested on its own.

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

**The context menu** sits beside the DOM input adapter, not inside it or the
router. It is not a tool: a right press is a press no tool accepts, and the result is an
event with a position, not a command. `interact/context-menu/context-menu-input.ts`
listens on the same root for `contextmenu`, the press (to know whether it is still below
its drag threshold), the touch long-press timer and the menu key. The decisions are pure
functions next to it (`context-target.ts`: target from the ordered hits, the
select-on-open rule and keyboard placement; `long-press.ts`: the touch state machine), so
they run in Node like the tools. The only thing it asks of the DOM input adapter is
`cancelGesture("context-menu")` for a press that has not started dragging. The mount file
`view-context-menu.ts` owns the typed emitter behind `view.on` and attaches the input
once `view-editing.ts` has built the router; with no listener registered the input does
nothing at all, so the browser's own menu keeps working. In QtNodes this is a
`contextMenuEvent` override on the scene or the item, and the menu is a `QMenu`; here the
host builds the menu in the overlay and runs registered commands.

```mermaid
flowchart LR
  dom["contextmenu, pointer,<br/>keydown (root)"] --> cmi["context-menu input<br/>(interact/context-menu)"]
  cmi -- "pure: target, select-on-open,<br/>long-press step, keyboard placement" --> logic["context-target.ts,<br/>long-press.ts"]
  cmi -- "cancelGesture(reason)" --> input["DOM input adapter<br/>(interact/input)"]
  input --> router["tool router<br/>(interact/tools)"]
  cmi -- "apply(change)" --> sel["selection model<br/>(interact/selection)"]
  cmi -- "emit callback" --> hook["view-context-menu.ts<br/>(mount): view.on"]
  hook --> host["host listener: menu in the overlay,<br/>view.commands.run(id)"]
```

**A pending connection choice** lives beside the router too, not in it. When the
policy offers several alternatives for the port a connection is dropped on, the connect
tool ends its gesture with a `choose` effect instead of a commit, and a small DOM-free
controller (`interact/choice/connection-choice.ts`) asks the host's async chooser and
waits. The router's unit is "a pointer that is down"; a choice has no pointer, and
keeping the tool non-idle after the release would bend the router's invariants (the
active pointer, capture release, auto-pan, no shortcuts during a gesture) for every tool.
The controller has two states, idle and pending with a token and an `AbortController`:
an answer counts only while its token is current, choosing commits one `connect` naming
the policy's key through the same command path as tool commits, and every other exit
aborts the signal and commits nothing. The mount file `view-connection-choice.ts` adds the
capture-phase Escape and press listeners and the model's removal and reset events. In
QtNodes terms this is a modal `QMenu::exec` at the drop point, made asynchronous and
cancellable, with the menu supplied by the host.

```mermaid
flowchart LR
  tool["connect tool<br/>(interact/tools)"] -- "choose effect<br/>(source, target, alternatives)" --> runner["effect runner<br/>(interact/input)"]
  runner -- "host.choose callback" --> wiring["view-connection-choice.ts<br/>(mount)"]
  wiring --> ctrl["choice controller<br/>(interact/choice)"]
  ctrl -- "request + AbortSignal" --> host["host chooser<br/>(picker in the overlay)"]
  host -- "key or undefined" --> ctrl
  ctrl -- "host.commit callback:<br/>connect {choice}" --> model["editable model<br/>(core, via index.ts)"]
  dom["Escape, press, removal, reset"] --> wiring
```

## 8. Code map

The source tree is grouped by layer, lowest first. A module may import from its own layer
and from any layer below it, never from above. `src/architecture.test.ts` holds the same
table and fails on a wrong-way import, on a runtime import cycle between files, and on
view code reaching core other than through `src/core/index.ts`.

```
src/core/                                                            (@paceholder/nodeeditor-js)
  base/       result.ts, ids/    Result, Rejection, MisuseError;     implemented
                                 branded IDs, counter generator
  data/       model/             records, validation, store,         implemented
                                 indexes, reader, frozen state
              node-types/        node type registry, diagnostics     implemented
              patch/             patches: apply, invert, integrity   implemented
  edit/       policy/            connection policy                   implemented
              capabilities/      permissions                         implemented
              commands/          command planners                    implemented
              adapter/ events/   adapter contract, local adapter,    implemented
              history/           change events, undo/redo
              intents/           submission intent decoder,          implemented
                                 delegated creation intents
  space/      geometry/          transforms, shapes, node geometry,  implemented
                                 paths (line, cubic, polyline)
              routing/           routers, route registry,            implemented
                                 orthogonal candidates
              spatial-index/     AABB tree                           implemented
              scene/             geometry scene and picking          implemented
  io/         snapshot/          JSON snapshot shape, validator,     implemented
                                 diff, versioned document save/load
              fragment/          clipboard fragments: extract,       implemented
                                 envelope text, paste/duplicate
                                 planners
              sync/              snapshot adapter: pending layer,    implemented
                                 sync and rebase, settling, history,
                                 delegated creation
  graph-model.ts                 createGraphModel facade             implemented
  synced-model.ts              createSyncedModel facade          implemented
  index.ts                       public entry
src/view/                                                     (@paceholder/nodeeditor-js/view)
  platform/   dom/               layer stack, container metrics      implemented
              frame-scheduler.ts, viewport-state.ts, model-binding.ts,
              render-stats.ts
  render/     primitives/        grid, path tracing, placeholder     implemented
              theme/             theme tokens, style resolution      implemented
              assets/            asset service, SVG screening,       implemented
                                 zoom buckets, bitmap cache
              registries/        painter contracts, registries,      implemented
                                 fallbacks
              presets/           image-symbol, card, port glyph and  implemented
                                 connection painters
              paint/             background, scene and interaction   implemented
                                 layers, LOD, overview, gesture
                                 bitmap, previews
  interact/   selection/         selection model                     implemented
              tools/             tool contract, router, tools        implemented
              input/             DOM input adapter, key input,       implemented
                                 effect runner, view events
              context-menu/      context-menu input, target and      implemented
                                 selection rule, touch long-press
              choice/            connection chooser types, options,  implemented
                                 pending-choice controller
              commands/          command registry, keymap, view      implemented
                                 commands
              clipboard/         clipboard service, native-event     implemented
                                 bridge, paste placement
              overlay/           DOM overlay host, presence          implemented
  view-types.ts, view-editing.ts, view-context-menu.ts,              implemented
  view-connection-choice.ts, mount-view.ts
  index.ts                       host API (@paceholder/nodeeditor-js/view)
  advanced.ts                    building blocks (@paceholder/nodeeditor-js/view/advanced)
src/react/                       provider, mount component, hooks,   implemented
                                 node overlay, view controls
```

How the layers depend on each other. An arrow means "may be imported by", and the test
checks it against the import statements. `space` and `io` are siblings: neither imports
the other. Inside a layer, folders may import each other as long as no runtime import
cycle between files appears.

```mermaid
flowchart BT
  subgraph core["src/core (@paceholder/nodeeditor-js)"]
    base["base/<br/>result, ids"] --> data["data/<br/>model, node-types, patch"]
    data --> edit["edit/<br/>policy, capabilities, commands,<br/>history, adapter, events"]
    edit --> space["space/<br/>geometry, routing,<br/>spatial-index, scene"]
    edit --> io["io/<br/>snapshot, fragment, sync"]
    space & io --> facade["graph-model.ts, synced-model.ts,<br/>index.ts"]
  end
  subgraph view["src/view"]
    platform["platform/<br/>dom, frame scheduler, viewport,<br/>model binding, render stats"] --> render["render/<br/>primitives, theme, assets,<br/>registries, presets, paint"]
    render --> interact["interact/<br/>selection, tools, input, context-menu,<br/>choice, commands, clipboard, overlay"]
    interact --> mount["view-types.ts, view-editing.ts, view-context-menu.ts,<br/>view-connection-choice.ts, mount-view.ts"]
    mount --> entries["index.ts (view)<br/>advanced.ts (view/advanced)"]
  end
  facade -- "only through src/core/index.ts" --> platform
  entries --> react["src/react"]
```

Three things worth knowing about the layers, none of them a cycle between files:

- `edit/` is one layer because its folders lean on each other: `adapter/` creates the
  event hub and the local history, and `events/` and `history/` import back from
  `adapter/types.ts`, but only the type `HistoryState`. `Revision` and `OperationId`
  live in `base/`, because the reader, the adapter and the events all need them.
  `space/scene` listens to model changes, which is why `space/` sits above `edit/`.
  Inside `space/`, `routing/` imports `geometry/` (the polyline and Bezier builders) and
  `scene/` imports both; `geometry/` imports neither, so there is no cycle.
- Inside `render/`, `primitives/` holds the drawing helpers that registries, presets and
  paint layers share (`paintGrid`, `tracePath`, the placeholder painter, the padlock and
  pin icons of `icons.ts` that group frames, the connect preview and node badges draw, and the paint
  frame with `setMatrix`), so those three do not import each other at runtime. The
  preview data shapes (`ToolPreview` and the connect candidate types) live in
  `paint/previews/preview-types.ts`, and `interact/tools/tool-types.ts` re-exports them,
  so rendering never imports interaction.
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

Suggested reading order for the implemented code: `base/result.ts` → `base/ids/ids.ts` →
`base/ids/id-generator.ts` → `data/model/records.ts` → `data/model/store.ts` →
`data/model/reader.ts`.
[guide-core-model.md](guide-core-model.md) walks through them with examples.

To use the library rather than read it, start with
[guide-using-the-model.md](guide-using-the-model.md): creating a model, editing,
events, undo, patches, and save/load through the public API. To put a model on screen, continue with
[guide-view.md](guide-view.md): mounting a view, geometry and painter registrations,
assets, themes, overlays, picking and render statistics. The geometry and snapshot
formats are described in [geometry.md](geometry.md) and [format.md](format.md).
