# Document and snapshot format

Audience: anyone who saves, loads or exchanges graphs outside the live model.

This page answers what a graph looks like outside the live [model](../glossary.md#model):
the [snapshot](../glossary.md#snapshot) (a [graph](../glossary.md#graph) as plain JSON) and
the [document](../glossary.md#document) (versioned JSON text that wraps a snapshot), how
they are loaded and checked, and the limits that apply. The rules are in
`openspec/specs/serialization/`; the code is in `src/core/io/snapshot/`.

One snapshot shape serves save and load, test and benchmark fixtures, clipboard fragments,
and the graphs app code hands a [synced model](../glossary.md#synced-model) with
`syncGraph`. Every incoming snapshot goes through the same validator.

## 1. Graph snapshot

This section answers which fields a snapshot has and which rules they follow. This page
describes format version 2.

```json
{
  "format": "@paceholder/nodeeditor-js/graph",
  "version": 2,
  "idCounters": { "c": 1, "n": 2, "p": 3 },
  "nodes": [
    {
      "id": "n1",
      "type": "pipe",
      "position": { "x": 0, "y": 0 },
      "size": { "width": 40, "height": 20 },
      "title": "Inlet",
      "ports": [
        { "id": "p1", "type": "hydraulic", "name": "a", "limit": 1,
          "placement": { "x": 0, "y": 0.5, "orientation": 180 } },
        { "id": "p2", "type": "hydraulic", "name": "b", "signature": { "end": "plus" },
          "placement": { "x": 1, "y": 0.5, "orientation": 0 } }
      ],
      "payload": { "length": 2 }
    }
  ],
  "connections": [
    { "id": "c1", "ends": [{ "node": "n1", "port": "p2" }, { "node": "n2", "port": "p3" }] }
  ]
}
```

Entries mirror the model records (`NodeRecord`, `PortRecord`, `ConnectionRecord`,
`GroupRecord`) field
for field. Two differences: ports are embedded in their node (in presentation order) and
do not repeat their `node` field.

| Entry | Required | Optional (omitted when equal to the default) |
| --- | --- | --- |
| snapshot | `format`, `version`, `nodes`, `connections` | `idCounters`, `groups` (omitted when empty); reserved `assemblies`, `references`, `routes` |
| node | `id`, `type`, `position`, `size`, `ports`, `payload` | `rotation` (0), `mirrored` (false), `z` (0), `title`, `status`, `capabilities`, `group` |
| port | `id`, `type` | `limit` ("unlimited"), `label`, `name`, `signature`, `placement` |
| connection | `id`, `ends` (two endpoints, in the order drawn) | `kind` ("default"), `route` (omitted when empty) |
| group | `id`, `title` | `locked` (false), `pinned` (false), `style` |

Rules:

- IDs are opaque non-empty strings without whitespace. They are unique across all entity
  kinds in one snapshot.
- `rotation` is a clockwise quarter turn count 0 to 3. Coordinates and sizes are finite
  numbers; sizes are not negative. `limit` is an integer of 0 or more, or `"unlimited"`.
- Positions lie in the supported world range: each coordinate within plus or minus 1e7,
  each node width and height at most 2e7. Anything outside fails with `out-of-range`.
- `payload` is application data. It must be plain JSON (see section 5). Use `null` for none.
- A port's `signature` is any plain JSON value the app chooses and is checked like a
  payload: plain data only, nested no deeper than `maxPayloadDepth`, and inside a
  document or clipboard text within `maxDocumentChars`. A key named `__proto__` is kept
  as plain data and never changes an object's prototype. A port's `name` is a non-empty string; two ports of one
  node with the same name fail with `duplicate-id` at that node's `ports`. Old keys of
  version 1 fail with a message that says what replaced them (see
  [Version 2](#version-2)).
- A port's `placement` is `{ "x", "y", "orientation"? }`. `x` and `y` are fractions of the
  node's unrotated body box, each between 0 and 1; a value outside fails with
  `out-of-range` at that key, so a pixel value cannot slip in. `orientation` is a finite
  number of degrees, clockwise as seen on screen, 0 to the right and 90 down. Any other
  key fails at its path; the old `normal` says that it is now `orientation`.
- Unknown fields are rejected, not dropped, so no data is silently lost.
- The reserved sections must be absent or empty. A non-empty one fails with
  `unsupported-section`.
- `route` is an ordered list of pinned segments, `{ "kind": "segment", "orientation":
  "horizontal" | "vertical", "at": <finite number> }`, in world coordinates from the
  first end. An unknown kind or orientation or a non-finite `at` fails the
  load naming the connection, an `at` outside plus or minus 1e7 fails with
  `out-of-range`, and a route holds at most 256 entries (`maxRouteConstraints`), counted
  before any entry is read.
- The format checks structure only: a connection from a port back to its own node, or two
  connections between the same ports, loads without complaint. Whether such connections
  are allowed is the connection policy's decision when they are drawn.
- Load fills the defaults back in; export omits them.

### Version 2

This section answers what changed from version 1. Ports and connections changed shape, so
the version went from 1 to 2:

- A port has `type` (once `typeKey`), and may have `name`, `signature`, `limit` and
  `placement`. It has no direction; what a port means to the app goes in `signature`. A
  port without `limit` is unlimited.
- A placement holds `orientation` in degrees instead of the `normal` vector.
- A connection holds `ends`, a list of two endpoints in the order drawn, instead of `from`
  and `to`.

A version 2 entry that still has an old key fails with `invalid-shape` at that key's path,
and the message names the new key:

| Old key | Path | Message |
| --- | --- | --- |
| `direction` | `nodes[i].ports[j].direction` | `"direction" was removed; describe the port with "signature"` |
| `typeKey` | `nodes[i].ports[j].typeKey` | `"typeKey" is now "type"` |
| `normal` | `nodes[i].ports[j].placement.normal` | `"normal" is now "orientation", in degrees` |
| `from`, `to` | `connections[i].from`, `connections[i].to` | `"from" and "to" are now "ends", a list of two endpoints` |

Any other unknown key fails as `Unknown field`. A whole version 1 snapshot or document is
refused as `unsupported-version`; see [§7](#7-migrations).

### Groups

This section answers how groups are written. A group is a visual frame around nodes. The snapshot lists groups in `groups`, and each
member node names its group in `group`. A group stores no rectangle and no member list:

```json
{
  "format": "@paceholder/nodeeditor-js/graph",
  "version": 2,
  "nodes": [
    { "id": "n1", "type": "pipe", "position": { "x": 0, "y": 0 },
      "size": { "width": 40, "height": 20 }, "group": "g1", "ports": [], "payload": null },
    { "id": "n2", "type": "pipe", "position": { "x": 100, "y": 0 },
      "size": { "width": 40, "height": 20 }, "group": "g1", "ports": [], "payload": null }
  ],
  "connections": [],
  "groups": [
    { "id": "g1", "title": "Inlet stage", "locked": true, "style": "note" }
  ]
}
```

- A node belongs to one group or to none. A `group` that names no entry of `groups`, and
  a group that no node names, each fail with `dangling-reference` at their path
  (`nodes[0].group`, `groups[1]`).
- Group IDs share the one ID space: a group ID that a node, port or connection also uses
  fails with `duplicate-id`.
- `title` is at most 200 characters; a longer one fails with `out-of-range`. `style` is
  a key the view's theme resolves; an unknown key is kept and drawn in the default style.
- `locked` and `pinned` are omitted when false, and `groups` and `group` are omitted when
  there is nothing to write, so a document without groups has no group fields at all.
- A fragment holds a group only when the group itself was copied, with all its members.
  A member copied without its group is written without `group`.

### Ordering

This section answers in which order entries are written. Order is explicit in arrays and never depends on object key order.

- `nodes`: paint order, `(z, insertion sequence)` ascending. The last node is painted on
  top. Loading assigns insertion sequence in array order, so a loaded model paints and
  lists nodes in snapshot order.
- `ports` inside a node: the node's presentation order.
- `connections`: collection order.
- `groups`: collection order, which is also the stacking order of overlapping frames.
- Object keys are written in a fixed order, so equal state gives byte-identical JSON text.
  The keys of the ID counters are written sorted.

### ID high-water marks

This section answers why a deleted ID is never handed out again after save and load.
`idCounters` holds the ID counters, the ID generator's state, copied from the model on
export. The default generator keeps one counter per kind (`n`, `p`, `c`, ...), so a deleted
`n7` is never handed out again after save and load. On load the model's ID counters become
the snapshot's and are then advanced past every ID found in the snapshot, group IDs included
(through the generator's `observe`), so a hand-edited file with a node `n12` and the node
counter at 9 still cannot cause reuse. A custom generator without `observe` has its ID
counters used as-is. Their values must be text or safe integers, and a key named
`__proto__` is an error at its path (`idCounters.__proto__`), so nothing in them is lost or
misread. The default generator ignores an observed counter above 2^50, which counting could
never reach. A snapshot saved before the field was renamed has `idCursor` instead; loading
it fails with an error at `idCursor` that names `idCounters`.

### Fragments

This section answers what a fragment is. A fragment is a snapshot without `idCounters` whose connections reference only nodes
inside it. Pass `fragment: true` to `validateSnapshot`, or `exportSnapshot(model,
{ fragment: true })`. Copy, cut, paste and duplicate use fragments; see
[§9](#9-clipboard-envelope) for the clipboard text around them.

## 2. Document

This section answers what a saved document holds besides the graph.

```json
{ "format": "@paceholder/nodeeditor-js/document", "version": 2, "graph": { "...": "snapshot" },
  "viewport": { "x": 0, "y": 0, "zoom": 1 }, "selection": ["n1"] }
```

- `saveDocument(model, options)` returns the JSON text. It holds only committed durable
  state. Functions, caches, previews and pending edits are never part of it. On a synced
  model, `saveDocument` and `exportSnapshot` read `model.confirmedReader()`, the
  [confirmed state](../glossary.md#confirmed-state), so an edit the backend has not
  answered is never written.
- `viewport` and `selection` are written only when the caller passes them. On save and
  load they are validated as strictly as the graph: the viewport has only `x`, `y` and
  `zoom`, its position lies within plus or minus 1e7 and its zoom from 0.001 to 1000
  (`out-of-range` otherwise), and the selection lists each existing ID once
  (`duplicate-id` for a repeat). They are returned in the report; the model never stores
  them.
- `loadDocument(model, text, options)` checks the text length, parses, checks format
  and version, validates the whole graph, and only then replaces the document. It
  performs no network or file access. Asset references stay plain strings in payloads;
  resolving them is the job of the asset resolver the app passes to the view (the `assets`
  option of `mountView`).
- Output is compact by default (`indent` is optional). Loading and saving an unchanged
  document gives an identical string.

## 3. Loading

This section answers what a load does to the model.

`loadSnapshot` and `loadDocument` replace the whole document in one step: the model's
contents, the ID counters and local history are replaced, and one `reset` event is
emitted. This is not an undoable edit. On any error nothing changes and no event fires.
Nodes of unregistered types load unchanged, keep their payload opaque, and are
reported as `unresolved-type` diagnostics, separately from validation errors. On a synced
model a load is a reset as well: every pending edit settles as rejected with
`document-replaced` (see [the synced-model guide](../guides/synced-model.md#how-every-answer-settles)).
To show the backend's graph without a reset, app code calls `syncGraph` instead.

## 4. Errors

This section answers what a failed validation reports.

Every error has a `code`, a `message`, the JSON `path` of the offending value
(`nodes[3].ports[1].id`, `""` for the root), and the affected `entities` (IDs). The
validator collects the errors it finds, sorted by path, up to `maxErrors` (100); when it
found more, one last `limit-exceeded` entry at the root path says how many were left out.
In documents, graph errors have the prefix `graph`. Validation never throws: a migration
or codec of the app's that throws, or an input object whose property getter throws, becomes
an error (`invalid-shape`, or `non-json-payload` for a codec).

| Code | Meaning |
| --- | --- |
| `invalid-shape` | Wrong type, missing field, unknown field, bad JSON text |
| `unsupported-format` | The `format` tag is not the expected one |
| `unsupported-version` | The version is not the one this library reads: older without a migration, newer, or unknown; never guessed |
| `unsupported-section` | A reserved section is non-empty |
| `non-json-payload` | A payload holds a value that is not plain JSON (Date, Map, undefined, function, NaN, cycle, class instance) |
| `limit-exceeded` | A size limit was exceeded |
| `malformed-id` | An ID is empty or contains whitespace |
| `malformed-record` | A record field is out of range (for example rotation) |
| `duplicate-id` | Two entities share an ID |
| `non-finite` | A coordinate, size or z is not a finite number |
| `dangling-endpoint` | A connection names a node or port that does not exist |
| `dangling-reference` | A selection entry names an ID that does not exist; a node names a missing group; a group has no member |
| `out-of-range` | A coordinate, size or zoom lies outside the supported range |
| `port-node-mismatch` | A connection endpoint names a port that belongs to another node |
| `invalid-limit` | A port limit is not an integer of 0 or more, or `"unlimited"` |

The same codes appear in `SNAPSHOT_ERROR_CODES`. Duplicate codec registration reports
`duplicate-type`.

## 5. Payloads and codecs

This section answers how a payload that is not plain JSON is saved.

By default a payload must be plain JSON data. A node type whose payload holds other
values registers a `PayloadCodec` (`encode` to JSON, `decode` back) in a
`PayloadCodecRegistry` passed to `saveDocument` and `loadDocument`/`loadSnapshot`.
Without a codec, save fails with `non-json-payload`, naming the node and the field path;
nothing is dropped. Codecs are the app's code and are never taken from a document. A
synced model takes them as `payloadCodecs`.

## 6. Limits

This section answers how large an incoming graph may be. `SnapshotLimits` can be set per
call (`limits`, or `syncLimits` on a synced model):

| Limit | Default |
| --- | --- |
| `maxNodes` | 100 000 |
| `maxConnections` | 200 000 |
| `maxPortsPerNode` | 1 024 |
| `maxPayloadDepth` | 64 |
| `maxDocumentChars` | 64 Mi (text length, checked before parsing) |
| `maxRouteConstraints` | 256 (never above 256, the model's own limit) |
| `maxErrors` | 100 (errors reported; the rest are counted in one entry) |

## 7. Migrations

This section answers how an older document version is read.

Older document versions can be upgraded by functions the app passes to `loadDocument`
(`migrations: { [fromVersion]: (doc) => Result<{ doc, warnings }> }`), applied one
version at a time. A migration from version 1 returns a version 2 document whose graph
also says version 2. The library ships no migration: a version 1 document loads only
through one that app code registers. `loadSnapshot` and `syncGraph` take no migrations
and read version 2 only. Without a matching migration, an older or newer version fails
with `unsupported-version`, and for an older one the message says that a migration is
needed. A migration is code the app passes in; code or expressions inside a document are
never executed.

When you migrate version 1 by hand, mind two changes of meaning. Dropping `direction` makes the
former inputs unlimited, so give them `limit: 1` if they should keep one wire. And under a
policy with `compatible`, a type mismatch is rejected with the code `incompatible`, not
`type-mismatch`.

## 8. Snapshot diff

This section answers how the patch between a model and a snapshot is computed.

`diffSnapshot(reader, target, { codecs })` returns, as a `Result`, the patch that turns
the current model into a validated target snapshot: removes (connections, ports, nodes,
groups), then adds, then field updates, then in-place connection endpoint updates (connections
keep their ID). A membership change is an update of the node's `group` field. Equal
state gives an empty patch. New entities receive fresh insertion
sequence numbers when the patch is applied. A synced model uses the same diff to apply a
sync as only the difference.

Pass the codecs the model was loaded with. For a type with a codec the current payload is
encoded and compared with the snapshot's JSON, and the snapshot payload is decoded only
for an add or an update; without them, a model holding decoded payloads would differ from
its own snapshot everywhere. A codec failure makes the result an error list. `jsonEqual`,
which the diff uses, calls two different objects that are not plain objects or arrays
(two `Date`s, a `Map` and `{}`) unequal.

## 9. Clipboard envelope

This section answers what copy puts on the clipboard and how a paste reads it.

Copy writes a fragment as `text/plain`, wrapped in a small envelope with its own format
marker (`FRAGMENT_FORMAT`, `"@paceholder/nodeeditor-js/fragment"`) and version (`FRAGMENT_VERSION`,
2, raised from 1 with the port and connection changes of format version 2):

```json
{ "format": "@paceholder/nodeeditor-js/fragment", "version": 2,
  "fragment": { "format": "@paceholder/nodeeditor-js/graph", "version": 2,
                "nodes": [...], "connections": [...] },
  "external": [ { "id": "c7", "ends": [{ "node": "n3", "port": "p9" },
                                       { "node": "n5", "port": "p2" }] } ] }
```

- `fragment` is an ordinary fragment snapshot: the copied nodes in paint order with their
  ports in presentation order, payloads in their JSON form (through the type's codec when
  one is registered), and every connection whose two ends are copied nodes, selected or
  not, in collection order. Original IDs are kept; paste remaps them, so one fragment can
  be pasted any number of times.
- `external` lists, by original IDs and in collection order, the connections that reached
  outside the copied nodes. They are never part of `fragment.connections`, so the fragment
  stays valid on its own. A paste drops them unless the app asks to preserve them
  (`external: "preserve"`).
- `fragmentToText` writes the keys in a fixed order, so equal selections give equal text.

`parseFragmentText(text, { limits, codecs })` treats the text as untrusted:

1. The length is checked against `maxDocumentChars` before `JSON.parse`
   (`limit-exceeded`).
2. Text without the marker, or that is not JSON, is `not-a-fragment` and is never parsed
   as a graph. That is how ordinary clipboard text is told apart.
3. Any other envelope version, version 1 included, is `unsupported-version`; text copied
   with an older version is not converted, so the nodes have to be copied again.
4. `fragment` goes through `validateSnapshot` in fragment mode with the limits; `external`
   entries are shape-checked, and each must have exactly one end on a node of the
   fragment, whose port belongs to that node (`invalid-shape` or `port-node-mismatch` at
   `external[i]`); payloads must decode through their codecs.

Errors are returned sorted by JSON path (paths start with `fragment.` or
`external[i]`), up to `maxErrors`. `parseFragmentValue` does the same for an object that is already parsed.

Why plain text and not a custom MIME type: the async Clipboard API only guarantees
`text/plain`, `text/html` and `image/png`; custom types work in Chromium only, and Safari
hands them back only to pages of the same origin. Text works in every supported browser,
across tabs and origins, and doubles as the export/import format. Pasting into a text
editor shows JSON, which is acceptable.

Previous: [Interaction](interaction.md) | Next: [Geometry](geometry.md)
