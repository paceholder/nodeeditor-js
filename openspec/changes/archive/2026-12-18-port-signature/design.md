# Design

## Goal

A general node editor with extension points for arbitrary shapes, port locations, port
orientations and matching rules. The defaults are simple and look like today's editor. Dataflow
meaning (input, output, one wire per input) is not part of the general framework; it is an
optional second layer built on the same public foundations. The lower layer is the general graph
model; the upper layer adds input and output ports, the output-to-input rule and the helpers that
read them. The layers are composed, not inherited: the upper one supplies ready-made policies,
port specs, card geometry and helpers for extension points the lower one already has. It adds
semantics only and never moves or computes data.

## The model

```ts
// a port
{ id, node,
  type: "electrical",                          // plain string; the library reads it
  name: "plus",                                   // optional pin name, unique within the node
  signature: { end: "plus", flow: "i" },          // any JSON; the library never reads it
  limit: "unlimited",                             // the default when omitted
  placement: { x: 0, y: 0.5, orientation: 180 } } // a point on the node (fractions 0..1) and the
                                                  // direction in degrees a wire leaves

// a connection
{ id, kind: "default", ends: [{ node, port }, { node, port }] }  // drawn order, no meaning
```

| Field | Decides | Read by |
| --- | --- | --- |
| `type` | what the port carries: the default match, the port look, the wire kind | the library |
| `name` | the pin's name, to find the port by name | app code and `findPort` |
| `signature` | anything else the app cares about | the app's own functions |
| `limit` | how many connections | the policy |
| `placement` | where the port sits and which way wires leave | geometry |
| connection `kind` | colour, width, dash; also the route shape | theme and route registry |

## Decisions

- **One open signature, not a role.** A word, a pair, or a domain with several variables and a
  sign: one optional JSON value covers all of them, and the library never reads inside. It reuses
  the `Payload` type, so storing, diffing, copying and undo need no new machinery. A plain string is
  a valid signature.
- **A port can have a name.** It names the pin within its node (`plus`, `in1`), so symbols and
  generated code address pins by name with `findPort(reader, node, name)`. It follows the same path
  as `label`; the one new rule is that names are unique within a node. The id stays the identity.
- **One word, two sizes.** `signature` is free JSON that the library never reads. When composite
  ports are built, their structured description is a signature with a defined shape that the
  library does read; the composite spec then refines this plain case. Nothing is renamed.
- **`type` stays.** The library reads it (default match, port glyph and style, wire kind). If an
  app also puts a type inside the signature, that copy is the app's.
- **`compatible(first, second)` replaces the type check.** Ports with different types must be able
  to meet, such as a reduced port and a full one. The other generic checks stay: different ports,
  no self-loop, no duplicate in either order, limits. Self-loops and parallel wires stay off by
  default. A rejection has the code `incompatible` and the app's reason as its message.
- **`compatible` is symmetric.** The user may drag from either port, and revalidation uses the stored order, so the rule must answer the same for (a, b) and (b, a). A dataflow rule checks both orders itself.
- **Neutral ends.** `ends` keeps the drawn order and nothing turns a connection round. An app that
  needs a source and a target reads it from the signatures.
- **Placement is a point plus an orientation in degrees.** Fractions of the body keep the key
  names `x` and `y` and must lie between 0 and 1, so a pixel value cannot slip in. No absolute
  placement is added. The stored orientation replaces the `normal` vector; the anchor the
  geometry computes still holds a unit vector for the router and painters.
- **Placement rules are functions the presets take.** The image-symbol preset already has
  `typePlacement(port, index)`. The card gets `sideOf(port, index)`, which names the side of any port: `left`, `right`,
  `top` or `bottom`, so one card can have inputs on top and outputs on the right. Ports of a side
  keep model order; left and right keep the card's fixed row pitch, so stretching a card never
  moves ports relative to each other, and top and bottom spread along the edge. Both receive the whole port record and so can read the signature. An app
  with wider needs writes its own geometry, as before.
- **A signature change rebuilds the node's geometry**, like a placement change, so a rule that
  reads the signature takes effect at once. The scene rebuilds a node only for the port fields it
  knows; since `sideOf` and `typePlacement` receive the whole port, the list is every field they
  may read: `type`, `name`, `label`, `signature` and `placement` (not `limit`).
- **The default look.** Without a placement or a rule, ports alternate left and right in model
  order. A node with one input listed first and one output looks as before. A node whose output is
  listed first, a node with only outputs, and a node with several inputs do not: the ports
  alternate sides unless the app or the dataflow layer says otherwise.
- **No dataflow in the framework.** A later optional entry `@paceholder/nodeeditor-js/dataflow`
  ships `inputPort`, `outputPort`, a policy (output joins input, an input takes one wire) and the
  card geometry that puts inputs left and outputs right by default (`dataflow.card()`, or
  `dataflow.card({ inputs: "top", outputs: "right" })`; `layout: "vertical"` is a shorthand for
  inputs top and outputs bottom), and the helpers `outputOf`, `inputOf`, `inputsOf` and
  `outputsOf` that read the signatures. It uses only the public foundations above and
  no other entry imports it. It is the next change after this one and ships in the same release.

## Reproducing today's editor

Each old behaviour belongs to one generic mechanism, and the dataflow entry only sets it. The
view reads the limit alone: a port with as many wires as its limit is full, a press on it pulls
its wire off, and nothing there reads `direction`.

| Old behaviour | Generic mechanism | Set by the dataflow entry |
| --- | --- | --- |
| Inputs left, outputs right | `sideOf` on the card | `sideOf` by the signature |
| An input takes one wire | the port's `limit` | `inputPort` gives limit 1 |
| Pressing a full input pulls its wire off | limit reached | follows from limit 1 |
| Output joins input only | `compatible` | a symmetric rule that checks both orders |

The entry ships in the same release and must reproduce all four rows, checked on the rebuilt
demos. An app sets three things: the policy on the model, `sideOf` on the card, and the port
helpers in its node types. A recipe and a demo show a left-to-right editor in about ten lines.

## How the use cases are written

```ts
// a plain editor: nothing to configure
const model = createGraphModel({});

// plus joins minus: the policy is passed to the model
const policy = createDefaultConnectionPolicy({
  // returns true, or the reason the two ports may not meet
  // compatible replaces the equal-type check, so the rule checks the type itself
  compatible: (a, b) =>
    a.type !== b.type ? "the types differ"
    : endOf(a) === endOf(b) ? "a plus joins a minus"
    : true,
});
const model = createGraphModel({ registry, connectionPolicy: policy });

// the old look without the dataflow layer: the geometry is registered for the node type
const card = createCardGeometry({
  sideOf: (p) => (p.signature === "in" ? "left" : "right"),
});
geometry.register("mixer", card);

// a node type for a symbol with hardcoded pins (a physics symbol); port ids are made per node
ports: () => [
  { type: "electrical", name: "a", signature: { end: "plus" },
    placement: { x: 0, y: 0.5, orientation: 180 } },
  { type: "electrical", name: "b", signature: { end: "minus" },
    placement: { x: 1, y: 0.5, orientation: 0 } },
]

// wire look and shape by kind
// kindOf must answer the same for (a, b) and (b, a): the kind is part of the verdict key
const policy = createDefaultConnectionPolicy({ kindOf: (a, b) => relationOf(a, b) });
// createGraphModel({ registry, connectionPolicy: policy })
const theme: ThemeInput = { typeOverrides: { inheritance: { connectionColor: "#333" } } };
routes.register("inheritance", createOrthogonalRouter());
```

## Port snapping

Port snapping keeps working, and it gets simpler. The anchor carries its orientation in degrees
(in world space, after rotation and mirroring) next to the unit vector that the router and
painters use. A stored angle can be any finite number; it is normalized to the range from 0 up
to 360 (a stored -45 is read as 315). Snapping compares the
degrees: two ports may snap when the angle between their orientations, the smaller way round
from 0 to 180, is at least `minAngle`. The default is 45, so ports that face the same way
(0 apart, or less than 45) do not snap, and opposite (180), perpendicular (90) and diagonal pairs
(45 or 135) do. `minAngle: 0` lets every pair snap. The option replaces the set
`directions` (opposite, perpendicular, co-directional) that is not released yet; one number is
simpler to explain and covers the diagonal case. A port without an orientation pairs with any.
Rotation is in quarter turns and mirroring flips an angle, so all of it is adding 90 or flipping
the stored angle, with no sine or cosine in the decision. Levelling ports along an axis is unchanged.
One change follows for diagonal pins: today an exactly diagonal pin snaps with any pin, and now
two pins that face the same diagonal do not snap by default.

## Workflow for 1D physical modelling

Icons with fixed pins are the simple case: the node type declares its ports with their
placements once, and every node of that type gets them, with the pin name in the signature.

- Pin positions and orientations are written next to the symbol, in fractions of the icon.
- `compatible` holds the domain rules (equal domain, plus to minus, a reduced port to a full one).
  Its reason shows in the connect preview.
- A round icon needs no side form: each pin has its point and orientation.
- Because the data is plain JSON in a table, it is easy to generate (for example from the symbol
  library an app already has), and the library needs no authoring tool.

## Not in this change

- Input and output, an output-to-input rule and any dataflow meaning (next change).
- Members and mappings on a connection (`composite-signatures`); a plain signature is its opaque
  case.
- A per-wire shape, per-pair colour, mixed-type kinds, arrow markers, end labels, a minimum count,
  showing a problem on a wire.
- Absolute port placement in world units.
- Data stored on a connection.
- A port look chosen by the signature (a style-key function on the view). Until then an app shows the
  difference in a popup: the `hover` event names the port, the app reads its signature from the
  model and draws arrows or a charge sign in the DOM overlay at the port. Whether the event also
  carries the port's screen position is not checked here.

## Rules that must stay true

- One completed gesture is one history entry. A refused or cancelled gesture leaves the model
  unchanged, and a failed reconnect keeps the old connection.
- Deterministic ordering: ports of a side are placed in model order, and no map iteration order
  decides anything.
- Stable ids: a signature, name or placement change keeps the port's id and its attachments.
- The verdict flow is unchanged: `evaluate` stays synchronous, an async validator's verdicts are
  cached under an order-free key, evaluation never calls the validator, commit revalidation reads
  only the cache, and undo and redo are not refused for a missing verdict. Every input route
  (gesture, command, paste, duplicate, `setPorts`) uses the same policy.
- The connect preview keeps its target states (unavailable, disabled, occupied, compatible,
  incompatible, pending) and shows the reason in words.
- A port's signature is never taken from its position, and the library's geometry never reads it.
- Routing never reads the signature and gives the same route for either stored end order.
- `connection-rejected` events keep their shape; one code is renamed and one is added.

The places that name a port direction today are listed in [inventory.md](inventory.md).

## Changelog wording (draft)

> Changed (breaking): ports no longer have a direction. A port may carry a free `signature` (any
> JSON) that the library stores and never reads, and an optional `name`; `typeKey` is now `type`.
> A connection has two neutral `ends` instead of `from` and `to`. The default connection policy
> checks equal types, self-loops, duplicates and limits; the option `compatible(a, b)` replaces
> the type check. A port without a limit is unlimited. A placement carries `orientation` in
> degrees instead of `normal`, and the card takes `sideOf`. Port snapping takes `minAngle`.
> Snapshot format version 2; version 1 files need a migration. The rejection code
> `direction-mismatch` is gone and `incompatible` is new.

## Risks

- A signature is untyped (it has the type `Payload`), so a typo fails silently and the app must
  narrow it before reading a field. The docs show one TypeScript type in the app, with one reader
  function used by every rule (`endOf`, `relationOf` above); a typed helper can wait for real use.
- The connect gesture calls `compatible` for candidate ports as the pointer moves, and commit
  revalidation calls it again. It must be pure and fast; a test with a large signature guards it.
- Breaking: `direction`, `from` and `to`, `normal`, the default limit and the default anchors
  change, and snapshot version 2 refuses version 1 files. Allowed before 1.0.0, and no migration
  ships. Renaming `from` and `to` touches about 60 source files, the docs and the demos.
- Without the dataflow entry the commonest case, left-to-right cards, takes more code than today.
  The two ship in the same release, and the entry's tests carry the four rows above.

## Decided against

- Data on a connection. With one end fixed, the other end can read that port's signature, so a
  wire needs no data of its own, and data that travels along wires belongs to a dataflow layer.
