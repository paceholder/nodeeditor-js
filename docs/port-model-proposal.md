# A neutral port model: proposal for consumer review

Status: built and in review as one pull request (2026-12-18). It carries the OpenSpec changes
`port-signature` and `add-dataflow-entry`. The page below is the proposal and the research behind
it; where the built API differs, the section "State of the port model" at the end of the
[consumer findings](consumer-integration-findings.md#state-of-the-port-model-and-what-to-check-2026-12-18-later)
lists the differences. Names marked *(proposed)* were settled as written, apart from what that
section says.

The consumer questions are in [section 12](#12-what-we-ask-the-consumer). The short version:
**the core stops knowing "input" and "output"; a port gets a free description that the app owns;
the old behaviour comes back as an optional second layer with the same results.**

The two layers: the lower one is the general graph model, with nodes, ports, connections, history,
geometry and view, and no notion of direction. The upper one is the dataflow entry. It adds input
and output ports, the output-to-input rule, one wire per input, the left-and-right look and the
helpers that read them. It is composed, not inherited: it supplies ready-made policies, port specs,
card geometry and helpers for extension points the lower layer already has, and it adds semantics
only. The library still never moves or computes data.

## 1. Why

Today the core speaks the language of dataflow, although the library never moves or computes
data:

- A port must say `input`, `output` or `undirected`.
- The default policy joins an output to an input and turns the wire round, so `from` is always
  the output.
- An input takes one wire by default (the default limit depends on the direction).
- The default anchors put inputs left and outputs right.
- A connection has a `from` end and a `to` end, and revalidation insists on that order.

For schematics, diagrams and 1D physical models this is the wrong vocabulary:

- A port can sit on any side, and what it means belongs to the app.
- What a port carries can be more than one word: a domain (electrical, thermal), several
  variables (flow, energy, a scalar), a sign convention, which end of a pair it is.
- A closed set of three words cannot hold that, and a new field for every need would not either.

## 2. The design in one page

```ts
// a port
{ id, node,
  type: "electrical",                             // a plain string the library reads (was typeKey)
  name: "plus",                                   // optional pin name, unique within the node
  signature: { end: "plus", flow: "i" },          // any JSON; the library never reads it
  limit: "unlimited",                             // the default when omitted
  placement: { x: 0, y: 0.5, orientation: 180 } } // a point on the node and the direction in degrees
                                                  // a wire leaves

// a connection
{ id, kind: "default", ends: [{ node, port }, { node, port }] }   // drawn order, no meaning
```

| Field | Decides | Read by |
| --- | --- | --- |
| `type` | what the port carries: the default match, the port look, the wire kind | the library |
| `name` | the pin's name, so code finds the port by name | app code and `findPort` |
| `signature` | anything else the app cares about | the app's own functions |
| `limit` | how many connections the port takes | the policy and the view |
| `placement` | where the port sits and which way wires leave | geometry |
| connection `kind` | wire colour, width, dash, and shape (through the route registry) | theme and routes |
| `label` | the text shown at the port | painters |

Three hooks carry the app's rules. All three get the whole port records, so they can read the
signature:

| Hook | Question | Where |
| --- | --- | --- |
| `compatible(a, b)` | may these two ports meet? returns `true` or the reason | default policy option |
| `kindOf(a, b)` | what kind is the new wire? (exists since 0.7.0) | default policy option |
| `sideOf(port, index)` | which side of the card? | card geometry option (the image-symbol preset already has `typePlacement(port, index)`) |

## 3. Decisions, with the reason

1. **One open signature, not a role.** A word, a pair or a domain with several variables: one
   optional JSON value covers all of them. The library stores, diffs, copies and undoes it and
   never reads inside. A plain string is a valid signature. A role field was rejected: the word
   promises a meaning the library does not give, and it would repeat the "closed set" problem.
2. **`type` stays a plain string that the library reads.** The default match, the port glyph and
   style, and the wire kind read it. Renaming `typeKey` to `type` was agreed in the discussion; it
   fits the node's `type`. The word `dataType` was rejected: "data" is a dataflow word.
3. **`compatible(a, b)` replaces the equal-type check.** Ports of different types must be able
   to meet (a reduced port and a full one). The other generic checks stay: different ports, no
   self-loop, no duplicate in either order, attachment limits. Self-loops and parallel wires stay
   off by default. A rejection has the code `incompatible` and the app's reason as its message.
4. **`compatible` is symmetric.** The user can drag from either port, and revalidation uses the
   stored order. A rule such as "output joins input" checks both orders itself.
5. **Neutral ends.** A connection stores `ends` in drawn order. Nothing turns it round, and the
   order means nothing to the library. An app that needs a source and a target reads the
   signatures (the dataflow layer ships helpers).
6. **Placement is a point plus an orientation in degrees.** The point is a fraction of the body
   (`x`, `y`, both between 0 and 1, checked on load). `orientation` replaces the `normal` vector;
   0 points right, 90 points down. No side form, no angle-around-the-body form, no absolute
   placement.
7. **Placement rules are functions the presets take.** Image-symbol: `typePlacement` (exists).
   Card: `sideOf` *(proposed)*, which names the side a port goes to: `left`, `right`, `top` or
   `bottom`, for any port, so one card can have inputs on top and outputs on the right. The ports of
   one side are spread along that edge in model order. Left and right keep the card's fixed row
   pitch below the title bar, so stretching a card never moves ports relative to each other; top
   and bottom spread along the edge. A port the rule leaves out follows the default.
8. **A port can have a name.** One optional string, unique within its node, found with
   `findPort(reader, node, name)`. The id stays the identity.
9. **A signature change rebuilds the node's geometry**, so a placement rule that reads the
   signature takes effect at once.
10. **No data on a connection.** With one end fixed, the other end reads that port's signature.
    Data that travels along wires belongs to a dataflow layer, and the library never computes.
11. **Dataflow stays out of the framework.** An optional entry
    `@paceholder/nodeeditor-js/dataflow` *(proposed)* reproduces today's behaviour on the public
    foundations. No other entry imports it. It ships in the same release.
12. **Version 2 file format, no migration shipped.** Version 1 files are refused unless the app
    registers a migration.
13. **Composite signatures stay a later, structured kind** of the same word (an existing
    specification, not built). The plain signature is its opaque case.

## 4. Scenario A: a left-to-right editor with the core layer alone

Nothing in the framework knows "input". The app says what a port is and which side it uses.

```ts
import {
  createGraphModel, createNodeTypeRegistry, createDefaultConnectionPolicy,
  createGeometryRegistry, createCardGeometry,
} from "@paceholder/nodeeditor-js";

// the app's own description of a port, with one reader used by every rule
type Sig = "in" | "out";
const sigOf = (p: { signature?: unknown }) => p.signature as Sig | undefined;

// 1. node types: ports are plain specs
const registry = createNodeTypeRegistry();
registry.register({
  type: "mixer", label: "Mixer", defaultSize: { width: 140, height: 80 },
  ports: () => [
    { name: "a",   type: "number", signature: "in",  limit: 1, label: "a" },
    { name: "b",   type: "number", signature: "in",  limit: 1, label: "b" },
    { name: "sum", type: "number", signature: "out",           label: "sum" },  // unlimited by default
  ],
});

// 2. the model: an output joins an input, from either drag direction
const policy = createDefaultConnectionPolicy({
  // compatible replaces the equal-type check, so the rule checks the type itself
  compatible: (a, b) =>
    a.type !== b.type ? "the types differ"
    : sigOf(a) === sigOf(b) ? "an output joins an input"
    : true,
});
const model = createGraphModel({ registry, connectionPolicy: policy });

// 3. the look: inputs on the left, outputs on the right (any of the four sides works)
const card = createCardGeometry({
  sideOf: (p) => (sigOf(p) === "in" ? "left" : "right"),
});
const geometry = createGeometryRegistry(card);   // the fallback: every node type uses this card
```

`sideOf(port, index)` receives a port record and its place in the node's port list, and answers
`"left"`, `"right"`, `"top"` or `"bottom"`, or nothing to use the default. It is written once: the
registry takes a fallback geometry, so one card serves every node type without its own geometry.

Common operations:

```ts
const must = <T>(x: T | undefined): T => { if (!x) throw new Error("not found"); return x; };

// create three nodes and keep their ids
const [n1, n2, n3] = [0, 300, 600].map((x) => {
  const made = model.createNode("mixer", { x, y: 0 });
  if (made.status !== "accepted") throw new Error("the node was not created");
  return made.changed.nodes[0];
});

// find pins by name, not by index
const sum = must(findPort(model.reader, n1, "sum"));
const a   = must(findPort(model.reader, n2, "a"));

// connect: same call as today; the order of the two ends means nothing
model.connect({ node: n1, port: sum.id }, { node: n2, port: a.id });   // accepted
model.connect({ node: n2, port: a.id }, { node: n1, port: sum.id });   // also accepted

// a second wire into the full input: rejected, as today
const out3 = must(findPort(model.reader, n3, "sum"));
const r = model.connect({ node: n3, port: out3.id }, { node: n2, port: a.id });
r.status === "rejected" && r.rejection.code;      // "capacity-exhausted"

// two outputs: rejected with the app's reason
// rejection.code "incompatible", message "an output joins an input"

// reading a wire: two ends in drawn order (was from and to)
const wire = model.reader.connections()[0];
wire.ends;                                         // [{ node, port }, { node, port }]
```

## 5. Scenario B: the same editor with the dataflow entry

```ts
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";                 // (proposed)

const registry = createNodeTypeRegistry();
registry.register({
  type: "mixer", label: "Mixer", defaultSize: { width: 140, height: 80 },
  ports: () => [
    dataflow.inputPort("number",  { name: "a",   label: "a" }),                  // signature { flow: "input" }, limit 1
    dataflow.inputPort("number",  { name: "b",   label: "b" }),
    dataflow.outputPort("number", { name: "sum", label: "sum" }),
  ],
});

const model    = createGraphModel({ registry, connectionPolicy: dataflow.policy() });
const geometry = createGeometryRegistry();
geometry.register("mixer", dataflow.card());               // inputs left, outputs right (today's look)
// any sides:     dataflow.card({ inputs: "top", outputs: "right" })
// top to bottom: dataflow.card({ layout: "vertical" })     // shorthand: inputs top, outputs bottom

mountView(container, { model, geometry });                  // as today
```

The dataflow questions have helpers. They return a `{ node, port }` pair, or nothing when the wire
has no output end (for example two ports without a signature):

```ts
const out = dataflow.outputOf(model.reader, wire);   // the end the data comes from (was `wire.from`)
const inn = dataflow.inputOf(model.reader, wire);    // the end it goes to (was `wire.to`)

// typical use: walk the graph from an output
for (const w of model.reader.connectionsOfPort(out.port)) {
  const next = dataflow.inputOf(model.reader, w);
  // evaluate next.node
}

const ins  = dataflow.inputsOf(model.reader, nodeId);    // a node's input ports, in order
const outs = dataflow.outputsOf(model.reader, nodeId);   // its output ports, in order
```

### Reproducing today's editor

Each old behaviour belongs to one generic mechanism, and the dataflow entry only sets it. The view
reads the limit alone: a port with as many wires as its limit is full, a press on it pulls its
wire off, and nothing in the view reads `direction`.

| Old behaviour | Generic mechanism | Set by the dataflow entry |
| --- | --- | --- |
| Inputs left, outputs right | `sideOf` on the card | `sideOf` by the signature |
| An input takes one wire | the port's `limit` | `inputPort` gives limit 1 |
| Pressing a full input pulls its wire off | the limit is reached | follows from limit 1 |
| Output joins input only | `compatible` | a symmetric rule that checks both orders |

What stays the same for an app: `model.connect`, `portsOf`, `mountView`, the history, the
snapshot functions, the theme. What changes: the port specs, `from` and `to`, the policy option,
the card option, and the file format.

## 6. Scenario C: 1D physical modelling with icons

The case: components drawn as icons with fixed pins at hard-coded positions and arbitrary
orientations; several variables per port; ports of different types that may still connect; rules
decided by the app.

```ts
import { createImageSymbolGeometry } from "@paceholder/nodeeditor-js";

// the app's description of a pin, with one reader used by every rule
type Pin = { end: "plus" | "minus"; domain: "electrical" | "thermal"; vars: string[] };
const pinOf = (p: { signature?: unknown }) => p.signature as Pin | undefined;

registry.register({
  type: "resistor", label: "Resistor", defaultSize: { width: 60, height: 24 },
  ports: () => [
    { name: "p", type: "electrical", signature: { end: "plus",  domain: "electrical", vars: ["v", "i"] },
      placement: { x: 0, y: 0.5, orientation: 180 } },        // left edge, wire leaves to the left
    { name: "n", type: "electrical", signature: { end: "minus", domain: "electrical", vars: ["v", "i"] },
      placement: { x: 1, y: 0.5, orientation: 0 } },          // right edge
  ],
});
registry.register({
  type: "heater", label: "Heater", defaultSize: { width: 50, height: 50 },
  ports: () => [
    { name: "in",  type: "thermal", signature: { end: "plus", domain: "thermal", vars: ["T", "q"] },
      placement: { x: 0.5, y: 0, orientation: 270 } },        // top, wire leaves upward
    { name: "out", type: "thermal", signature: { end: "minus", domain: "thermal", vars: ["T", "q"] },
      placement: { x: 0.85, y: 0.85, orientation: 45 } },     // a diagonal pin
  ],
});

geometry.register("resistor", createImageSymbolGeometry({ paintedMargin: 6 }));
geometry.register("heater",   createImageSymbolGeometry({ paintedMargin: 6 }));
```

The rules, including a reduced port that connects to a full one:

```ts
const shared = (a: Pin, b: Pin) => a.vars.filter((v) => b.vars.includes(v));

const policy = createDefaultConnectionPolicy({
  compatible: (a, b) => {
    const x = pinOf(a), y = pinOf(b);
    if (!x || !y)               return "a port has no description";
    if (x.domain !== y.domain)  return `${x.domain} does not join ${y.domain}`;
    if (x.end === y.end)        return "a plus joins a minus";
    if (shared(x, y).length < 2) return "the ports share too few variables";
    return true;                 // symmetric: nothing depends on the order
  },
  kindOf: kindFromSharedType,                          // wire kind = the shared domain
});

const model = createGraphModel({ registry, connectionPolicy: policy });

const theme: ThemeInput = {
  typeOverrides: { electrical: { connectionColor: "#b33" }, thermal: { connectionColor: "#e80" } },
};
```

- The library never computes the variables. The solver reads the shared variables from the two
  signatures.
- Which variables a wire joins is not stored on the wire. For a partial overlap the solver
  derives it. If an app needs to fix the mapping per wire, that is the later composite work.
- The signature rules and the placement table are plain JSON, so they are easy to generate from
  an existing symbol library.
- The rejection reason of `compatible` shows in the connect preview.
- A popup at a port that shows its description (arrows, a charge sign): the `hover` event names
  the port, the app reads the signature from the model and draws in the DOM overlay. Whether the
  event also carries the port's screen position is not checked yet.

## 7. Placement, orientation and snapping

A placement is a point on the node (fractions of the **bounding box** of the body, 0 to 1) and an
optional orientation. The body can have any outline, and the point can lie on it or inside it.

```ts
placement: { x: 1,   y: 0.5, orientation: 0 }     // right of the box, halfway down; wires leave right
placement: { x: 0.5, y: 1,   orientation: 90 }    // bottom of the box; wires leave downward
placement: { x: 0.9, y: 0.1, orientation: 45 }    // a diagonal pin
```

A round body needs no special form: put the point on the circle and the orientation outward.

```ts
const around = (deg: number) => {               // angles clockwise, 0 to the right
  const r = (deg * Math.PI) / 180;
  return { x: 0.5 + 0.5 * Math.cos(r), y: 0.5 + 0.5 * Math.sin(r), orientation: deg };
};
// pins 120 degrees apart: placement: around(0), around(120), around(240)
```

- Without `orientation` the port faces outward from the body at its point.
- A port without a placement alternates left and right in model order (the same as an undirected
  port today). The image-symbol default and the card rows follow this rule. This default and the
  card's `sideOf` assume a card-like body; for any other shape, give each port its own placement.
- Rotation and mirroring of the node apply to the point and the orientation.
- The two presets differ on purpose. The card spaces its rows by a fixed distance, so stretching
  a card keeps ports level between nodes, which keeps them snappable. The image-symbol preset
  uses fractions, so ports move with a stretch. That is right for a symbol that scales.
- Port snapping keeps working. The anchor carries its orientation in whole degrees (0 to 359; a
  stored -45 is read as 315). Two ports may snap when the angle between their orientations, the
  smaller way round (0 to 180), is at least `minAngle`. The default is 45, so ports that face the
  same way do not snap, and opposite (180), perpendicular (90) and diagonal pairs (45 or 135) do.
  `minAngle: 0` lets every pair snap. The option replaces the set `directions` (opposite,
  perpendicular, co-directional), which is not released yet.
- One change for diagonal pins: today an exactly diagonal pin snaps with any pin. Now two pins that
  face the same diagonal do not snap by default; a pin at 45 degrees still snaps to one at 90 or at
  225.

## 8. Breaking changes and migration

| Today | After | Work for an app |
| --- | --- | --- |
| port `direction` | `signature` (free JSON) | rename, and write the rule |
| port `typeKey` | `type` | rename |
| connection `from`, `to` | `ends` | rename; use `outputOf`/`inputOf` where the order mattered |
| an input has limit 1 by default | every port is unlimited by default | `inputPort` or an explicit limit |
| `normal` in a placement | `orientation` in degrees | convert |
| inputs left, outputs right by default | alternate left and right by default | `dataflow.card()` or `sideOf` |
| rejection code `direction-mismatch` | `incompatible` plus the app's reason | update code that reads it |
| file format version 1 | version 2; old files refused unless migrated | register a migration if needed |
| clipboard format | new version | none |

Size of the work in the library: about 65 source files for `from` and `to`, about 20 for
`typeKey` and 40 demo and benchmark lines, about 8 guide and reference pages, the demos.

### Behaviour that changes and is easy to miss

- **`compatible` replaces the type check.** A rule that only compares signatures accepts ports of
  different types. Write the type test into the rule (the snippets do).
- **`kindOf` and a backend validator must answer the same for both drag orders.** The kind is part
  of the key under which a verdict is cached, and one verdict serves both orders.
- **The request to the backend validator names two ports with no order.** A rule such as "nothing
  links into this component" can no longer read `proposal.to`; it checks both ports.
- **Edits replace the whole port.** An edit of a port that leaves out `limit`, `name` or
  `signature` resets that field. Today the same holds for `limit` (an omitted limit becomes the
  default of the direction).
- **Default sides depend on the order of ports.** A node whose output is listed first, or that has
  only outputs, no longer matches today's look unless the app or the dataflow card sets the sides.
- **Snapping of diagonal ports follows the angle rule.** Two ports snap when the angle between
  their orientations is at least `minAngle` (45 by default). Two ports that face the same diagonal
  no longer snap by default, as two ports that face the same horizontal way do not today. Today any
  exactly diagonal port snaps with any other.
- **A pushed snapshot is not re-checked.** If the backend changes a signature in a snapshot, the
  stored connections are not validated against `compatible`; the backend is the authority. An undo
  that later restores a wire can be refused if the new signatures no longer allow it.
- **Only snapshots of format version 2 are accepted** by `loadSnapshot` and `sync`. A migration
  can be registered for documents only.

## 9. Benefits, costs and risks

### Benefits

- **One concept for every port description.** A word, a pair or a structured value, with no new
  field per need, and no closed set to outgrow.
- **The core is general.** Schematics, diagrams, UML-style editors and physical models do not
  inherit dataflow behaviour.
- **Every rule has one place.** Matching in `compatible`, wire look in `kindOf` and the theme,
  wire shape in the route registry, placement in the geometry. Changing one never touches another.
- **The behaviour of the view depends on limits and placement only.** Nothing in it reads a port
  direction, so the change does not reach the gestures.
- **Fits the existing architecture.** The signature reuses the node payload type, so storage,
  diff, copy, undo and snapshots need no new machinery; the name follows the `label` path.
- **Dataflow keeps working** as a thin layer, with the old behaviour reproduced and tested on the
  rebuilt demos.
- **Snapping gets simpler and exact.** Whole degrees and the angle between two orientations, no sine or
  cosine in the decision.
- **Easy to generate.** The pin tables are plain JSON, which suits code generation from a symbol
  library.

### Costs

- **Breaking changes** in the port record, the connection record, the policy options, the format
  and the default look (section 8). Allowed before 1.0, but every consumer migrates once.
- **More to write for a plain dataflow app** unless it imports the dataflow entry (a few lines).
- **A signature is untyped** (the type is a JSON value). The app narrows it before reading, and a
  typo fails silently. One reader function per app, as in the snippets, limits the damage.
- **Four vocabularies to learn:** type, kind, signature, route. A concept page will explain which
  setting does which job.
- **The order of a wire means nothing**, so evaluation order, arrows and exporters call a helper
  instead of reading a field.

### Risks and how they are handled

| Risk | Handling |
| --- | --- |
| The dataflow entry does not reproduce the old editor | Four named behaviours are tested on the rebuilt demos; it ships in the same release or the release waits |
| `compatible` is called while the pointer moves | The connect preview asks only for ports within the capture radius, and caches answers; the rule must be pure, fast and symmetric; a test uses large signatures |
| A signature change leaves a port in the wrong place | The scene rebuilds the node's geometry on a signature change; a named test |
| A signature change leaves an invalid wire | A signature edit rechecks the port's connections, as a type edit does |
| An untrusted file carries a huge or hostile signature | Depth and size limits on load, and no keys that change an object's prototype |
| A pixel value written as a placement fraction | Fractions are checked between 0 and 1 on load and creation |
| Two ports of a node share a name | Rejected with a message where ports are created, changed and loaded |
| Version 1 files and clipboard text | Refused with a clear error; no migration is shipped |
| The word "signature" means two things later | The composite capability refines the same word and field; no rename |

## 10. What was considered and rejected

| Idea | Why not |
| --- | --- |
| A port `role` (also `tag`, `polarity`, `end`, `category`, `relation`) | Each promises a meaning, hints at two values or at text, or clashes with another word in the code; the project also rejects role-style lookups |
| Keep `direction` as an open string | Still hints at flow, and the library would be expected to act on it |
| A connection `payload` or `signature` | With one end fixed the other end reads that port's signature; wire data belongs to dataflow |
| A signature strategy object bundling matching, look and placement | Couples contracts that are meant to stay independent; three small hooks do the job |
| A separate `PortGeometry` contract next to `NodeGeometry` | A custom geometry already does everything; the presets' functions cover the simple case; may return if a second need appears |
| Side placements (`left`, `right`, `top`, `bottom`) and angles around the body | A point with an orientation covers every shape; the card's `sideOf` covers the common rows |
| Absolute port positions in world units | The card's fixed pitch covers snapping; symbols want fractions |
| The type inside the signature | The library reads the type for matching, look and wire kind, so it stays a plain field |
| Keep `from` and `to` and turn wires round | The order is a dataflow idea; it stays in the dataflow layer |
| A plain `typeKey` for every pin variant | It forces type keys to carry what the signature should |
| Wire shape chosen per wire | Shape is tied to the kind today; a later change if an app asks |

## 11. What the independent review found

A second reader audited the proposal against the code (read-only). Its report is unreviewed
model output; the items below were checked against the code before they were accepted.

Found and fixed in the proposal:

- Names in the examples did not exist (the real policy function is `createDefaultConnectionPolicy`;
  a node type's port spec has no `id`; the return value of `compatible` did not match the
  project's rejection shape).
- The scene rebuilds a node only for the port fields it knows, so a signature change would have left
  a rule that reads it stale.
- The snapping rules for diagonal ports contradicted each other; the angle rule settles it.
- The card ignores a port's own placement today, so honouring it is new behaviour and is specified.
- Other specifications still mention input and output (the card preset, port levelling and
  snapping, routing, the duplicate scenario) and one settled decision in the project
  configuration; tasks update them.
- The clipboard format has its own version and needs a bump; the fraction check was only in prose.

Raised and decided:

- **Addressing ports** such as "the second input" or "left-4": there is no such function today.
  Ports are found by id, or by filtering `portsOf(node)` on a field. The pin name and
  `findPort` close the gap. "left-4" itself is not offered: the side lives in the geometry, and a
  port with its own placement has no side.
- **Order of ends** and a rule that is asymmetric: the rule must be symmetric.
- **Pin look by signature** (a plus pin and a minus pin of one type look the same): left for later,
  with the popup as the interim answer.

Not verified: whether the `hover` event carries a port's screen position; the React wrapper and
keyboard navigation were only grepped for port-direction code.

## 12. What we ask the consumer

Please judge the proposal against the real model. Short answers are enough.

1. **Pins and icons.** Can every component be declared with fixed points and orientations in
   fractions of its icon? Do you need pins at a distance in pixels from an edge?
2. **Port description.** Is one JSON value per port enough for your domains, variables and sign
   conventions? Would you want a typed way to declare its shape?
3. **Matching.** Can every rule you need be written as a symmetric function of two port records?
   Do you need the node, or its neighbours, as input (for example "at most one heat source per
   node")? Today the function sees only the two records.
4. **Several variables and partial overlap.** Is it enough that the solver derives the shared
   variables from the two signatures, or must the mapping be stored on the wire?
5. **Direction of a wire.** Do you read `from` and `to` today? Would `outputOf` and `inputOf` from
   the signatures be enough?
6. **Pin look.** Is the hover popup acceptable for showing a pin's description, or do you need
   different glyphs for plus and minus pins now?
7. **Snapping.** Do your ports use orientations that are not multiples of 90 degrees? Is the
   change in how they pair acceptable?
8. **Migration.** Is a one-time rename plus file-format bump acceptable? Do you have stored
   version 1 documents that need a migration?
9. **Names.** `type`, `name` and `signature` are settled in the draft. The dataflow helper names (`inputPort`, `outputPort`, `policy`, `card`, `outputOf`, `inputOf`, `inputsOf`, `outputsOf`) are still open.

## 13. Plan

1. `port-signature`: the record changes, the policy option, the card option, geometry,
   orientation and snapping, the file format, the demos and the documentation.
2. The dataflow entry, in the same release, with tests for the four behaviours in section 5 and a
   rebuilt demo of a left-to-right editor.
3. A concept page that tells type, kind, signature and route apart, with two recipes: a card
   editor and an icon editor with a custom rule.

Later and separate: a way to show a problem on a wire, a minimum number of connections, arrow
markers and end labels, a different look for a port by its signature, a wire shape chosen per
wire, and stored member mappings (composite ports).
