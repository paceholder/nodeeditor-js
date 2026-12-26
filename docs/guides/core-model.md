# Guide: the core graph model

Audience: contributors, and anyone who wants the internals under the public API.

This page answers what the [model](../glossary.md#model) is built on: how failures are
reported, how IDs are made, what the records look like, and how the
[graph](../glossary.md#graph) is stored and read. It uses internal modules
(`createGraphStructure`, `createGraphReader`) that applications never call; the public API on
top of them (`createGraphModel`, commands, [patches](../glossary.md#patch), undo) is covered
in [using the model](using-the-model.md). If you only want to build on the library, you can
skip this page. How these parts fit together is on the
[architecture page](../concepts/architecture.md).

All examples run as they are in a Vitest test inside `src/core/data/model/`.

## 1. Results instead of exceptions

This section answers how the library reports a failure.

Anything that can fail for an *expected* reason returns a `Result`:

```ts
type Result<T> =
  | { ok: true; value: T }
  | { ok: false; rejection: Rejection };   // { code, message, entities }
```

```ts
import { validateNodeRecord } from "./validate-records.js";

const result = validateNodeRecord({ id: "n1", position: { x: Number.NaN, y: 0 } });
if (!result.ok) {
  console.log(result.rejection.code);  // "malformed-record" — required fields are missing
}
```

Every refusal the library reports, in any result, outcome, availability answer or event,
is in a field named `rejection`. Two other names mean something else: `reason` is a
plain-text explanation (or an enumerated cause) of a state that is not a refusal, such
as an edit still waiting for validation, and `error` is a value your own code threw and
the library caught (for example a throwing event handler).

`MisuseError` is *thrown*, but only for programmer mistakes, such as a malformed ID
literal or reading the graph in the middle of a write. If you catch `MisuseError` in
application code, something is wrong with the calling code, not with the user's input.

## 2. IDs

This section answers how entities are named and why a name is never used twice.

IDs are strings with a compile-time "brand", so you cannot pass a port ID where a node
ID is expected:

```ts
import { nodeId, portId } from "../../base/ids/ids.js";

const n = nodeId("n1");
const p = portId("p1");
// const wrong: NodeId = p;   // compile error: PortId is not a NodeId
```

New IDs come from a **generator**. The generator and its state belong to the model, not to
a view. The default one (`createCounterIdGenerator`) counts per kind, and an application
can pass its own as `createGraphModel({ idGenerator })`. It is *pure*: it does
not keep hidden state but returns the next ID together with updated **ID counters**, and the
caller decides whether to keep them. A planner can therefore allocate IDs for a patch that
may still be rejected, without burning numbers.

```ts
import { createCounterIdGenerator, EMPTY_ID_COUNTERS } from "../../base/ids/id-generator.js";

const gen = createCounterIdGenerator();
const a = gen.next("node", EMPTY_ID_COUNTERS); // a.id === "n1", a.counters = { n: 1 }
const b = gen.next("node", a.counters);        // b.id === "n2"
const c = gen.next("port", b.counters);        // c.id === "p1", c.counters = { n: 2, p: 1 }
```

The ID counters are saved with the graph. That is how a deleted `n2` stays retired forever.
When a graph arrives with IDs the generator did not mint (a hand-edited file, a
[backend](../glossary.md#backend)), `observe` moves the counters past them:

```ts
const counters = gen.observe?.("n41", c.counters) ?? c.counters; // { n: 41, p: 1 }
gen.next("node", counters).id;                                   // "n42"
```

The counters never wrap and never restart. `observe` ignores an ID whose counter is above
2^50, because counting from 1 can never reach it and tracking it would only use up the
counter. `next` throws `MisuseError` when the counter is not a non-negative safe integer or
the next one would pass `Number.MAX_SAFE_INTEGER`, instead of quietly starting again at 1
and reusing IDs. ID counter values in patches and snapshots must be text or safe integers.

When a patch commits, its ID counters are merged into the model's. A generator of your own can do
that itself with an optional `merge(current, incoming)`. Without one, a number replaces a
smaller number and any other incoming value (text, or a change of type) replaces the
current one, since the generator built the patch's counters from the ones the planner read.

## 3. Records

This section answers what the graph is made of. The full field list, with what each field
means, is in [what the model stores](../concepts/architecture.md#3-what-the-model-stores);
the diagram shows the main fields and how the records point at each other.

```mermaid
classDiagram
  class NodeRecord {
    id: NodeId
    type: string
    position: Vec2
    size: Size
    rotation: 0|1|2|3
    mirrored: boolean
    z: number
    ports: PortId[]
    payload: Payload
    group?: GroupId
  }
  class PortRecord {
    id: PortId
    node: NodeId
    type: string
    limit: number|unlimited
    name?: string
    signature?: Payload
  }
  class ConnectionRecord {
    id: ConnectionId
    kind: string
    ends: Endpoint[2]
  }
  class GroupRecord {
    id: GroupId
    title: string
    locked: boolean
    pinned: boolean
  }
  NodeRecord "1" o-- "*" PortRecord : ports (presentation order)
  ConnectionRecord --> PortRecord : ends {node, port}
  NodeRecord "*" --> "0..1" GroupRecord : group
```

Records are immutable. An update replaces the whole record object, which is what makes the
whole-graph state of [section 6](#6-graph-state-and-freezing) cheap. A node lists its ports,
and each port names its node; the structure checks that both sides agree. A node names its
group; a group lists no members (see [groups](groups.md#1-where-a-group-lives)).

## 4. Writing: batches

This section answers how the stored graph changes and what keeps it consistent.

The graph structure (`GraphStructure`, made by `createGraphStructure`) is the internal container inside a model
that holds the records and their indexes. It changes only inside `batch()`. Writes inside a batch are not visible to readers
until it ends, and when it ends the structure checks that the touched entities are
consistent:

```mermaid
sequenceDiagram
  participant W as Writer (the patch applier)
  participant S as Structure
  participant R as Reader
  W->>S: batch(tx => ...)
  activate S
  W->>S: tx.putNode / putPort / putConnection / remove...
  R-xS: reads throw MisuseError while the batch is open
  S->>S: end of batch: revision += 1, verify touched entities
  deactivate S
  R->>S: reads see the new, consistent graph
```

```ts
import { createGraphStructure } from "./graph-structure.js";
import { createGraphReader } from "./reader.js";
import { mkConn, mkNode, mkPort } from "./test-helpers.js";
import { portId } from "../../base/ids/ids.js";

const structure = createGraphStructure();
const graph = createGraphReader(structure);

structure.batch((tx) => {
  tx.putNode(mkNode("n1", { ports: [portId("p1")] }));
  tx.putNode(mkNode("n2", { ports: [portId("p2")] }));
  tx.putPort(mkPort("p1", "n1", { type: "hydraulic" }));
  tx.putPort(mkPort("p2", "n2", { type: "hydraulic" }));
  tx.putConnection(mkConn("c1", "n1", "p1", "n2", "p2"));
});

graph.revision();   // 1 — one batch, one revision, however many operations it held
```

(`mkNode`, `mkPort`, `mkConn` are test helpers that fill in defaults.)

The structure is deliberately simple: **it does not validate and cannot roll back**. Its
end-of-batch check is a safety net for bugs. If a batch leaves a connection pointing at a
removed port, the structure throws `MisuseError`:

```ts
structure.batch((tx) => void tx.removePort(portId("p2")));   // throws MisuseError
```

Validating *before* opening the batch is the job of the patch pipeline. The rule of thumb:
validated data goes into a batch, and a batch never fails for a reason the user caused.

Removing returns the removed record together with its insertion sequence `seq`, and
`put` accepts `{ seq }`. That is what lets undo put an entity back in exactly the order
it had before. A patch that adds an entity with an explicit `seq` is checked first: the
value must be an integer from 1 to 2^40 and must not be the `seq` of another live entity of
the same kind, otherwise the patch is rejected with `conflict` (`GraphReader.idWithSeq`
answers who holds a sequence). The bound keeps the automatic sequences, which count on from
the largest one seen, exact.

The batch also checks that no port is left without its node: the ports a node listed before
a replacement or removal are re-checked, so dropping `p2` from a node's `ports` without
removing `p2` throws. The patch pipeline refuses the same patch earlier with
`dangling-reference`.

## 5. Reading

This section answers how the graph is read.

`GraphReader` is the read API that views, policies, and planners use; on a model it is
`model.reader` (see [reader](../glossary.md#reader)). Every list comes
back in a deterministic order:

```ts
import { nodeId } from "../../base/ids/ids.js";

graph.getNode(nodeId("n1"))?.position;          // { x: 0, y: 0 }
graph.portsOf(nodeId("n1")).map((p) => p.id);   // ["p1"] — the node's presentation order
graph.connectionsOfPort(portId("p1"));          // [c1] — from an index, not a scan
graph.isPortConnected(portId("p1"));            // true — one lookup, no list
graph.neighbors(nodeId("n1")).map((n) => n.id); // ["n2"]
graph.paintOrder();                             // nodes by (z, seq): last one is on top
```

Adjacency queries use indexes kept up to date inside the batch, so asking for one port's
connections in a 20k-connection graph touches only that port's entries.

## 6. Graph state and freezing

This section answers how to hold on to the graph as it is now, and what protects records
from being changed by accident.

`graph.state()` returns the whole committed graph at the current revision. It is built
lazily, at most once per revision, and is cheap: it holds references to the immutable
records rather than copies.

```ts
const before = graph.state();
structure.batch((tx) => {
  const n1 = tx.getNode(nodeId("n1"));
  if (n1) tx.putNode({ ...n1, position: { x: 100, y: 0 } });   // replace, don't mutate
});
before.nodes[0]?.position.x;          // 0   — the old state still shows the old position
graph.state().nodes[0]?.position.x;   // 100
```

Records are frozen by default, so accidental mutation fails loudly:

```ts
const n1 = graph.getNode(nodeId("n1"));
(n1 as { z: number }).z = 5;   // TypeError in strict mode: the record is frozen
```

Production code may pass `freezeRecords: false` (to `createGraphStructure`, or to
`createGraphModel`) to skip the freezing cost. The `readonly` types still catch writes at
compile time.

Records reach the structure through validation (`validateNodeRecord` and its siblings), which
returns a new record holding only the record's own fields, with copies of positions, sizes,
port lists, endpoints, placements, overrides and route constraints. So a caller that changes
the object it submitted changes nothing in the model, and unknown keys are not stored. The
payload is the exception: it is application data of any size and is kept as given, which
means the model owns it after the submit (and, with freezing on, freezes it).

Validation also keeps records inside the supported world range: a node position coordinate
outside plus or minus 1e7, a node width or height above 2e7, or a route constraint outside
plus or minus 1e7 is rejected with `out-of-range`, and a connection holds at most 256 route
constraints (`limit-exceeded`). Loading a [snapshot](../glossary.md#snapshot), paste,
duplicate and raw patches all go through these checks.

## Where next

This section answers where to read on.

- [Using the model](using-the-model.md): the public API on top of this structure.
- [How an edit flows](../concepts/architecture.md#4-how-an-edit-flows): how patches, events
  and undo sit on top of the structure.
- `src/core/data/model/*.test.ts`: tests named after the rules this page describes.

Previous: [Installing](installing.md) | Next: [Using the model](using-the-model.md)
