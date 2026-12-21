# Guide: synced models

Audience: application developers whose graph is kept by a backend.

This guide answers how to edit a graph that a [backend](../glossary.md#backend) keeps: how
to create a [synced model](../glossary.md#synced-model), give it the backend's graph, answer
the edits it hands you, and deal with pending edits, conflicts and history.

Read [using the model](using-the-model.md) first: commands, results, events and patches work
the same way here. Everything below uses the public entry point `@paceholder/nodeeditor-js`
and runs in plain Node.

A complete example is in `src/core/test-support/test-backend/`: a backend of two lists (nodes
and links) behind a fake asynchronous connection, the mapping from edits to backend calls,
and a test that drives it (`npx vitest run src/core/test-support/test-backend`). The snippets
below are adapted from it; in your code, import from `@paceholder/nodeeditor-js`. Demo 8
(`demos/backend-and-saving`) shows the same flow in the browser.

## 1. Who talks to the backend

This section answers which code runs where, and which side calls which function.

The library runs in the page and never opens a network connection. Your
[app code](../glossary.md#app-app-code) is the only code that talks to the backend. The
chain is always:

**backend → app code → synced model → view**

Data moves along two paths, as the
[architecture page](../concepts/architecture.md#the-sync-path-and-the-edit-path) shows in
full:

- **Sync path: backend -> model -> view.** Your app code reads the backend's graph and calls
  `model.syncGraph(graph, revision)`. The model shows it; the view draws it.
- **Edit path: view -> model -> backend.** The user edits in the view. The model shows the
  edit at once and calls your `onSubmit` with it. Your app code sends it to the backend and
  gives the model the answer.

```mermaid
sequenceDiagram
  actor U as User or app code
  participant M as Synced model
  participant A as App code
  participant B as Backend
  U->>M: command (move, connect, delete, ...)
  M->>M: plan, check, show in the displayed state
  M-->>U: pending result (shown at once)
  M->>A: onSubmit(submission)
  A->>A: decodeIntents(submission) -> backend calls
  A->>B: one atomic batch per submission
  B-->>A: stored or refused
  A-->>M: { status: "accepted" } or { status: "rejected", rejection }
  M-->>U: settled (accepted: nothing to redraw. rejected: rolled back)
  B-->>A: change notification
  A->>B: read the whole graph
  A->>M: syncGraph(toSnapshot(doc), doc.version)
  M->>M: apply only the difference, as one external change
```

The model holds two versions of the graph:

- The [confirmed state](../glossary.md#confirmed-state) is what the backend has agreed to:
  the last synced graph, plus every edit the backend accepted since.
  `model.confirmedReader()` reads it.
- The [displayed state](../glossary.md#displayed-state) is the confirmed state plus the
  edits still waiting for an answer, in the order they were made. `model.reader` reads it.

Painting and picking read only the displayed state, so the view never waits for the
backend. Saving and exporting read only the confirmed state, so an edit the backend has
not answered is never written to a file.

## 2. Creating the model

This section answers which options a synced model needs.

```ts
import { createSyncedModel } from "@paceholder/nodeeditor-js";

const model = createSyncedModel({
  registry,                          // the node types the backend offers, as usual
  idGenerator: prefixedIds("alice"), // required, see below
  onSubmit,                          // section 4
  nodeCreation: "delegated",         // the backend names nodes and ports, section 7
  onDelegate,
  timeoutMs: 5000,                   // silence becomes an unknown outcome, section 5
});
```

`createSyncedModel` returns a `GraphModel`, so every command, `on`, `reader`, views and the
React bindings work unchanged. It adds `syncGraph`, `confirmedReader`, `pendingEdits`,
`placeholders`, `unconfirmed` and `settle`. Section 8 lists the other options.

The model is empty until the first sync (section 3).

### Which IDs you issue, and why the generator is yours

Nodes and ports are named by the backend (`nodeCreation: "delegated"`, section 7) or by the
model (`nodeCreation: "local"`, the default). **Connections are always named by the
model**, with the ID generator you pass, and the backend must keep that ID as the
connection's own ID. The backend cannot rename a connection, and the model never matches a
connection with another one by its endpoints.

The generator is a required option. The default generator of `createGraphModel` is a
counter per document (`c1`, `c2`, ...), unique only inside one model: two clients editing
one backend graph would both name their first connection `c1`. A synced model needs IDs that
are unique across every client. Two ways:

```ts
import { createCounterIdGenerator, type IdGenerator } from "@paceholder/nodeeditor-js";

// A counter behind a per-client prefix: alice.c1, alice.c2, ...
export function prefixedIds(clientId: string): IdGenerator {
  const counter = createCounterIdGenerator();
  const prefix = `${clientId}.`;
  return {
    next(kind, counters) {
      const { id, counters: next } = counter.next(kind, counters);
      return { id: `${prefix}${id}`, counters: next };
    },
    // A synced alice.c7 advances the counter, so a client that comes back under the
    // same prefix does not issue alice.c1 again.
    observe(id, counters) {
      if (!id.startsWith(prefix) || !counter.observe) return counters;
      return counter.observe(id.slice(prefix.length), counters);
    },
  };
}

// A random UUID per ID: nothing to coordinate, longer IDs.
export const randomIds: IdGenerator = {
  next: (kind, counters) => ({ id: `${kind}-${crypto.randomUUID()}`, counters }),
};
```

The prefix must be unique per client session (a user ID alone is not, if one user can
open two windows). A plain counter is safe only when one client ever edits the graph.
Creating the model without a generator is a type error; from untyped code it throws a
`MisuseError`.

### What the backend must check for a new connection

Because the model names connections, the backend is the second line of defence against two
clients connecting the same thing. It refuses two cases, and your app code answers with a
rejection:

| Case | Answer with code |
| --- | --- |
| A connection between the same two ports already exists, in either order | `duplicate-connection` |
| The ID is already used by another connection or another entity | `connection-id-claimed` |

A retry of the same ID with the same two ports must be safe: it is the same connection,
not a second one, so answer it as accepted. The model itself never sends an edit twice
(not even after a timeout, section 5), so this matters only for retries in your own
connection code.

The default connection policy already refuses a connection between ports that are
connected, unless `createDefaultConnectionPolicy({ parallel: true })` turns that rule off.
The backend keeps its own rule either way: the model only knows what you last synced, and
another client may have connected the pair a moment ago.

Either refusal rolls the connection back like any rejected edit (section 4).

A backend that cannot keep the model's connection IDs (one that always assigns its own) is
not supported. If a synced graph holds the user's new connection under another ID, the
model sees two different connections: it removes its own and adds the backend's.

## 3. Syncing the backend's graph

This section answers how the backend's graph reaches the model, on the first sync and on
every later one.

Sync the whole graph whenever it may have changed: at start, after every change
notification, after a reconnect, on a timer. Convert it to a graph
[snapshot](../glossary.md#snapshot) (the JSON shape of the [format page](../reference/format.md))
first; the backend keeps its own format.

```ts
async function refresh() {
  const doc = await backend.read();
  return model.syncGraph(toSnapshot(doc), doc.version);
}
```

A sync is **not** a reset, as `loadSnapshot` is:

1. The graph is checked by the same validator as `loadSnapshot`, with its size limits
   (`DEFAULT_SNAPSHOT_LIMITS`: 100 000 nodes, 200 000 connections, 1024 ports per node,
   256 route constraints per connection, a payload depth of 64; change them with
   `syncLimits`). Positions must lie within plus or minus 1e7. A problem returns
   `{ ok: false, status: "refused", rejection: [...] }` with JSON paths, and nothing
   changes, pending edits included. A payload codec that fails while comparing is reported
   the same way.
   The check covers shape, references and size limits, not the connection policy: a synced
   graph is trusted, because the backend is the last judge of its wires. A wire that the
   policy would reject (its `compatible`, say), or more wires on a port than its `limit`, is
   applied as sent.
   Keep such data out of the backend, or check it there before you build the snapshot.
2. The graph becomes the confirmed state. The pending edits are applied again on top of it,
   in order. One that no longer applies (its node is gone, say) leaves the display and is
   marked conflicted (section 5). One the graph already contains is not applied twice.
3. The model compares what it shows with that result and applies only the difference, as
   **one** `change` event with origin `external`:
   `{ ok: true, status: "applied", revision, operations }`. An equal graph changes nothing
   and publishes nothing.

Entities keep their IDs, so the selection, the viewport, the history and gestures on
untouched entities survive. A synced change never enters the local undo history. A sync
made from inside an event handler (or from inside `onSubmit`) is queued and applied after
the current dispatch: it returns `{ status: "queued", settled }`.

### Two kinds of revision

The library's revision (`model.revision()`, a submission's `baseRevision`,
`Accepted.revision`, every `change` event) is a plain integer that counts the changes of
the displayed state: every shown edit, rollback, and sync that changes something adds one;
an acceptance adds nothing.

The second argument of `syncGraph` is the backend's own token for that version of the
graph, of any type. It never becomes the library's revision. With it, a sync older than the
last applied one is ignored (`{ ok: true, status: "ignored", reason: "stale" }`), so a read
that comes back late cannot undo a newer one. An equal token is applied again, and a sync
without a token is always applied. Tokens are compared as finite numbers unless you pass
`compareRevisions(a, b)` (negative when `a` is older). A refused sync does not count as
applied.

### Gestures and syncs

A sync is an external change, so the usual rule applies: a gesture continues while the sync
leaves the entities it involves alone, and is cancelled otherwise, with a
`gesture-cancelled` view event naming the entities and the reason: `entity-removed` when
the sync removed one, `external-change` when it changed one. A rollback after a rejection is
an external change too: it cancels a drag of the rolled-back node with `external-change`,
and a gesture on a rolled-back new connection with `entity-removed`. A cancelled gesture
submits nothing. [Interaction](../reference/interaction.md#7-scoping-which-events-belong-to-the-editor)
lists every cancellation.

## 4. Edits and answers

This section answers what `onSubmit` receives and what it must give back.

`onSubmit` is called once per submission, in commit order, right after the edit is shown.
It does not wait for the answer to an earlier submission: you decide when each backend call
starts, and you may chain them. A submission carries the `operationId`, the `baseRevision`
it was planned against, the `patch`, a `label` and an `origin` (`local`, `undo` or `redo`).

### Naming what an edit does

`decodeIntents(submission, model.reader)` names what the patch does, so you map intents to
backend calls instead of reading patch operations:

| Intent | What it carries |
| --- | --- |
| `move` | every moved node with old and new position, and the route changes of the same patch (`routes`; ignore them if the backend keeps no routes) |
| `resize` | nodes with old and new size, and the position change of the same operation |
| `rotate` | absolute quarter turns, old and new (never a step) |
| `mirror` | the absolute flag, old and new, and the rotation change of the same operation |
| `create-node` | a node and its ports, for a model that names nodes itself |
| `delete` | removed nodes with their ports and every connection removed with them |
| `connect`, `disconnect` | one connection record |
| `reconnect` | one connection whose `ends` changed, with the old and new pair |
| `other` | every operation no other intent names, in patch order |

One gesture is one submission, so dragging three selected nodes is one `move` intent
listing all three. A **reconnect arrives as one `reconnect` intent** that keeps the
connection's ID, never as a disconnect plus a connect; if the backend only offers remove and
add, do both in one batch. A disconnect plus an unrelated connect in one patch stays two
intents. Rotation and mirroring are absolute values, so replaying an intent is harmless; a
backend with a relative "rotate by one" call turns the difference into steps itself.
`onSubmit` runs after the edit is shown, so `model.reader` already shows it; the decoder
reads it only for an old value the patch leaves out, and command patches leave none out.

```ts
const onSubmit = async (submission: Submission): Promise<BackendAnswer> => {
  try {
    const mapped = mapSubmission(submission, model.reader); // intents -> backend calls
    if (!mapped.ok) return { status: "rejected", rejection: mapped.rejection };
    const reply = await backend.apply(mapped.ops);           // one atomic batch
    return reply.ok
      ? { status: "accepted" }
      : { status: "rejected", rejection: rejectionOfReply(reply) };
  } catch (error) {
    // The call may or may not have reached the backend.
    return { status: "unknown", reason: `The backend did not answer: ${String(error)}` };
  }
};
```

Make one submission one atomic backend call where you can: a gesture the backend takes only
half of cannot be described to the model.

### The answer

A `BackendAnswer` is one of three shapes:

```ts
{ status: "accepted" }                                  // optionally nodeId, section 7
{ status: "rejected", rejection: { code, message, entities } }
{ status: "unknown", reason: "plain text" }
```

Every refusal travels in a field named `rejection`, here and everywhere else in the
library (`Result`, the rejected outcome, the `failure` event); `reason` is only the plain
text of a state that is not a refusal. Build the rejection with
`rejectionOf(code, message, entities?)`. When `entities` is empty the model fills in the
IDs the edit touched. Choose the code from `RejectionCode`: `unsupported-command` for an
edit the backend has no call for, `duplicate-connection` and `connection-id-claimed` from
section 2, `conflict` or `unknown-entity` when the backend's data moved on.

You can also answer later with `model.settle(operationId, answer)`, the same shape, for
example after your connection to the backend comes back. The first answer for an edit wins;
`settle` returns `false` when nothing was settled. Section 5 has the full table.

### What `plan` and `execute` return

Commands behave as on a local model, except that an edit that passes the model's own checks
is never accepted at once: it waits for the backend.

| Situation | `plan` | `execute` |
| --- | --- | --- |
| An edit the model's checks allow | `ready` with the patch | `pending` (shown at once); `settled` resolves to `accepted`, `rejected` or `unknown` |
| Called from inside an event handler | `ready` | `queued`; checked and shown after the current dispatch, then as above |
| Refused by policy, capabilities or validation | `rejected` | `rejected` at once; `onSubmit` is not called |
| Planned against an older revision (`submit` with `baseRevision`) | (not planned) | `rejected` with `stale-revision`; `onSubmit` is not called |
| The policy offers several plans | `choice` | `choice-required` |
| The connection validator has no verdict yet | `pending` | `unverified` |
| A creation under `nodeCreation: "delegated"` | `delegated` with the intent | `pending`; settles with the node ID (section 7) |
| Undo or redo | `history` | `pending`, or `rejected` with `edit-pending` (section 6) |

`accepted` carries `revision`, the library's revision when the edit settled, and for a
creation `nodeId`. An accepted edit is already on screen, so acceptance publishes no
`change` event. A rejection recomputes the display from the confirmed state plus the
remaining pending edits and applies the difference as one `change` with origin `external`,
then publishes a `failure` event with the backend's `rejection`. A rolled-back new entity
leaves the selection, and a gesture on a rolled-back entity is cancelled (section 3). A rollback is not an
undo entry. The same happens when an asynchronous connection validator accepted a
connection and the backend refuses it afterwards.

## 5. Pending edits, conflicts and unknown outcomes

This section answers what the model does with edits the backend has not answered, and how
to show them.

`model.pendingEdits()` lists every unanswered [pending edit](../glossary.md#pending-edit)
in submission order, each with its `operationId`, `label`, `patch`, `state` and, for the
last two states, a `reason`:

- `pending`: handed to `onSubmit`, no answer yet; displayed.
- `conflicted`: it no longer applies to the confirmed state after a sync, or after the
  backend refused an earlier edit; not displayed. The model publishes one `conflict` event
  (`operationId`, `reason`, `entities`) so you can tell the user, and keeps the edit listed
  until you answer it.
- `unknown`: you answered `unknown`, or `timeoutMs` passed without an answer. The edit
  stays displayed, is applied again on every sync, and is **never handed to `onSubmit`
  again**: the library does not retry, because it cannot know whether the backend applied
  it. It publishes one `resync-requested` event: fetch the graph, sync it, find out what
  happened, then `settle` the edit.

```ts
model.on("resync-requested", async ({ operationId }) => {
  await refresh();
  const applied = await backend.wasApplied(operationId);   // your own bookkeeping
  model.settle(operationId, applied ? { status: "accepted" } : {
    status: "rejected",
    rejection: rejectionOf("conflict", "The backend did not apply the edit"),
  });
});
```

### Showing what is unconfirmed

`model.unconfirmed()` returns the node, port and connection IDs that a displayed edit still
waiting for the backend touches. A mounted view passes it to painters as the `unconfirmed`
flag, and `placeholders()` (section 7) to interaction painters. No built-in painter draws
either, so the look is yours ([the view guide](view.md)). An accepted edit and a new
placeholder change nothing in the displayed state and publish no model event, so the view
does not repaint for them by itself: a painter that shows the flag needs
`view.invalidate("scene")` (or `view.invalidate("interaction")` for placeholders) when your
app code hands over or answers an edit, for example at the start and end of `onSubmit`.

### How every answer settles

Every answer, whether it comes from the promise of a callback or from `settle`, goes
through one table:

| Edit state | accepted | rejected | unknown |
| --- | --- | --- | --- |
| pending | leaves the list; its patch joins the confirmed state; no event | leaves the list; display recomputed in one external change; `failure` event | becomes unknown; `resync-requested` |
| conflicted | leaves the list; nothing changes (its effect is expected in the next sync) | leaves the list; nothing displayed changes; `failure` event | stays conflicted; logged |
| unknown | as for pending | as for pending | stays unknown; logged |
| no such edit (never issued, or already settled) | logged; `settle` returns false | logged; returns false | logged; returns false |

Further rules:

- A second answer for an edit that already has one is logged and changes nothing.
- If a sync already holds the effect of an edit you then reject, the effect stays: the
  synced graph wins over the rejection.
- `loadSnapshot` (opening another document) is a reset: every pending edit and placeholder
  settles as rejected with `document-replaced`, without rollback and without `failure`
  events.
- `dispose()` settles every unsettled result as rejected with `disposed` and publishes
  nothing.
- Answers, syncs and `settle` calls made from inside an event handler are applied after the
  current dispatch.

## 6. Undo and redo

This section answers who keeps the undo history. Choose with the `history` option:

- `"local"` (the default): the model keeps a stack of this user's edits in commit order,
  at most `historyLimit` entries when you set it. Syncs never enter it. An edit leaves the
  stack when the backend rejects it or it becomes conflicted. Undo submits the inverse
  patch to `onSubmit` like any edit. While the newest edit (the one undo would revert) is
  still pending or unknown, undo is refused with the code `edit-pending`, and
  `historyState().undoReason` says why; it becomes available when the answer arrives.
- `"backend"`: the backend keeps the history.
  `onUndo({ operationId })` and `onRedo` answer like `onSubmit`, the command is `pending`
  until they do, and the effect arrives with your next sync. `historyState()` is read from
  your `historyState` function (availability, labels, reasons) after every change and
  answer. The model records no entries, and the undo and redo key bindings still run.

## 7. Node creation by the backend

This section answers how the backend can name new nodes, and how paste and duplicate reach
it.

With `nodeCreation: "delegated"` the model never creates a node itself, because a node is
created together with ports only the backend knows. `createNode` (and every path that uses
it, such as a palette drop) issues no node or port ID and makes no patch. It hands
`onDelegate` a `create-node` intent (`operationId`, `type`, `position`, optional `payload`
and `title`) and returns `pending`. Meanwhile `model.placeholders()` lists a placeholder at
the requested position, which a view may paint; it is never in the displayed state, a
snapshot or the history.

Answer with the ID the backend gave the node, built with `nodeId(text)`:

```ts
const onDelegate = async (intent: DelegatedIntent): Promise<BackendAnswer> => {
  if (intent.kind !== "create-node") // create-fragment (paste) or duplicate
    return { status: "rejected",
             rejection: rejectionOf("unsupported-command", "This backend cannot copy") };
  const { type, position, title } = intent;
  const reply = await backend.apply([
    { op: "add-node", kind: type, x: position.x, y: position.y, label: title ?? type },
  ]);
  return reply.ok
    ? { status: "accepted", nodeId: nodeId(reply.created[0]) }
    : { status: "rejected", rejection: rejectionOfReply(reply) };
};
```

The result settles as accepted, with that `nodeId`, once a synced graph holds a node with
that ID (at once if the last sync already did). The node appears as part of that sync, with
the ports the backend gave it, and adds no history entry. Matching is by the ID only, so the
ID must be the one the node has in later syncs, not the ID of the backend's own operation
record: such an ID never matches, and the creation becomes unknown when `timeoutMs` passes
(the placeholder stays, marked unknown, and a `resync-requested` event is published). An ID
that another creation already claimed, or that existed before, is refused with
`node-id-claimed`. A refusal settles the result as rejected with the backend's rejection.

**Paste** first checks the fragment exactly like a local paste (shape, references, and the
fragment size limits, `fragmentLimits`, by default the snapshot limits of section 3); an
invalid fragment is rejected before `onDelegate` is called. Then `onDelegate` receives one
`create-fragment` intent: the nodes (type, position, title, payload, ports), the groups
copied with them, the placement `offset`, and the fragment's own connections, all addressed
with keys local to the fragment (`node-1`, `port-1`, `connection-1`), since none of them has
an ID yet. Connections to nodes outside the fragment appear only when the command asked to
preserve them, with the existing port IDs. Create the nodes, then the connections between
the ports the backend named, and answer plain `accepted`; the nodes arrive with your next
sync. The model cannot apply its connection policy to those connections, because their
ports do not exist yet: **the backend owns the policy for connections it creates from a
fragment**. If the backend cannot paste, answer `unsupported-command` with a message of your
own; the view reports exactly that message and nothing is created.

Copy and paste stay in the page: the fragment is JSON text on the system clipboard, so users
can copy in one client and paste in another without any copy buffer on the backend. The
backend sees only the paste, as the `create-fragment` intent above.

**Duplicate** is different, because the backend already holds everything it copies. No
fragment is built. `onDelegate` receives one `duplicate` intent:

```ts
{ kind: "duplicate", operationId,
  nodes: ["n7", "n9"],          // the nodes to copy, each once, in paint order
  connections: ["c3"],          // the connections the copy re-creates
  groups: ["g2"],               // groups to copy; omitted when none
  offset: { x: 20, y: 20 } }    // add this to every copied position
```

`connections` lists every connection between two of the listed nodes. When the command
asked to preserve external connections, it also lists those with one end on a listed node;
the copy keeps the other end where it is. Otherwise those are left out and reported as
excluded, as for a local duplicate. `groups` lists the selected groups, each copied with all
its members (they are in `nodes`). Put the copy of a node into the copy of its group when
that group is listed; a node whose group is not listed is copied as a free node. `offset` is
what a local duplicate would have added (one placement step from the keyboard). Send the IDs
to the backend, copy the records there as one operation, and answer plain `accepted` (no
`nodeId`), `rejected` with a rejection, or `unknown`. There is no placeholder: the copies
appear with the next sync, and the user's selection stays on the originals. Before
`onDelegate` is called, the model checks that the nodes and groups exist and that the node
types may be created, and refuses while the model is read-only.

To take over copy, cut or paste as well, replace those commands in the view
([the view guide](view.md#clipboard-copy-cut-paste-duplicate)).

With `nodeCreation: "local"` the model names nodes and ports with your generator, and a
creation is an ordinary submission (a `create-node` intent with the node and its ports); the
backend must then keep those IDs too.

A model-wide refusal of creation (`readOnly`, `capabilityDefaults: { create: false }`, or a
node type with `creatable: false`) is reported before any hand-over: `onDelegate` is not
called, no placeholder is shown and no ID is used. A type with `creatable: true` is exempt
from `create: false`. Nodes that arrive in a sync are never refused
([using the model](using-the-model.md#resizing) explains the defaults).

## 8. Options and limits

This section answers which other options a synced model takes, and what it does not do.

Options besides those of section 2:

- `history`, `historyLimit`, `onUndo`, `onRedo`, `historyState`: section 6.
- `timeoutMs`: the one wait for everything the backend answers: edits, undo and redo,
  creations and the connection validator. There is no default; without it the model waits
  forever. `timers` replaces the global timer functions (for tests).
- `syncLimits`: size limits of synced graphs (section 3).
- `compareRevisions`: the order of the backend's revision tokens (section 3).
- `payloadCodecs`: decode payloads of pasted fragments and of synced graphs.
- `onLog`: notes about ignored answers and changed edit states.
- `onHandlerError`: errors thrown by `failure` handlers.
- The usual model settings: `connectionPolicy`, `connectionValidator`, `readOnly`,
  `capabilityDefaults`, and so on ([using the model](using-the-model.md)).

Limits:

- The model syncs whole graphs. It has no protocol of changes tagged with revisions.
- A sync costs time linear in the graph size, even when little changed. Measured on a
  laptop for a one-node change: about 8 ms at 500 nodes and 87 ms at 5000 nodes (median),
  plus about a third when an edit is pending. Sync when the graph changed, not on every
  frame.
- The confirmed state is a second copy of the graph in memory.
- Unknown outcomes are neither retried nor deduplicated: you settle them.
- The model merges nothing and resolves no conflicts beyond applying pending edits again;
  the backend decides.
- The connection policy stays synchronous and local. A connection validator
  (`connectionValidator`) can ask the backend before a connection is made (it refuses
  for the backend's own reason with the code `backend-rejected`), and the backend still has
  the last word when the edit arrives.
- There is no built-in look for unconfirmed entities or placeholders.

Previous: [Groups](groups.md) | Next: [Interaction](../reference/interaction.md)
