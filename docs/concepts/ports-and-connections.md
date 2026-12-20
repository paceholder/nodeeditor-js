# Ports and connections

Audience: everyone who defines node types or writes connection rules.

## A port

A port is a connection point on a node. The model stores these fields:

```ts
{
  id: "p3",                       // minted by the model, never reused
  node: "n1",                     // the node it belongs to
  type: "number",                 // what flows through it; the library compares it
  name: "a",                      // the pin's name, unique within the node (optional)
  label: "a",                     // the text drawn at the port (optional)
  signature: { flow: "input" },   // your own description of the port (optional)
  limit: 1,                       // how many wires it takes; "unlimited" when omitted
  placement: { x: 0, y: 0.5, orientation: 180 },   // where it sits (optional)
}
```

Only `type` is required. In a node type you write the same fields without `id` and `node`;
the [dataflow layer](../guides/dataflow.md) has helpers that write them for an input or an
output.

| Field | The question it answers | Who reads it |
| --- | --- | --- |
| `type` | What flows through this port? | the library: the default match, the port look, a wire's kind |
| `name` | How does my code find this pin? | your code, and `findPort(reader, node, name)` |
| `label` | What does the user read? | the painters |
| `signature` | What else is true of this port? | your rules only; the library stores and copies it |
| `limit` | How many wires may it take? | the policy and the view |
| `placement` | Where is it, and which way does a wire leave? | the geometry |

## A connection

```ts
{ id: "c1", kind: "default", ends: [{ node: "n1", port: "p3" }, { node: "n2", port: "p5" }] }
```

- `ends` holds the two ends in the order they were drawn. The order means nothing to the library.
  A rule that needs "from" and "to" reads the signatures of the two ports; arrows read the
  model's direction policy, which does the same.
- `kind` is a label for the look: colour, width, dash and, through the router registry, shape.

## Which setting does which job

The words below are close, and they sit on different things.

| Word | On | Decides | Example |
| --- | --- | --- | --- |
| `type` | a port | whether two ports match by default; how the port looks | `"electrical"` |
| `signature` | a port | whatever your own rules need | `{ end: "plus", domain: "electrical" }` |
| `limit` | a port | how many wires | `1` |
| `kind` | a wire | how the wire looks | `"signal"` |
| direction | a wire | which end is the head; worked out by the model's direction policy, never stored | `{ way: "one", tail, head }` |
| route | a kind | the shape of the wire | orthogonal |

One sentence each: type is checked, kind is drawn, signature is yours, limit is counted.

## The rules the app writes

Four functions carry the app's meaning. They all receive whole port records, so they can read
the signature.

```ts
const policy = createDefaultConnectionPolicy({
  compatible: (a, b) => (sameDomain(a, b) ? true : "the domains differ"),    // may they meet?
  kindOf: (a, b) => domainOf(a) ?? "default",                                 // how does the wire look?
});
const model = createGraphModel({
  registry,
  connectionPolicy: policy,
  connectionDirection: ({ ports: [a, b] }) =>                                 // which end is the head?
    isSource(a) ? { way: "one", tail: a.id, head: b.id }
    : isSource(b) ? { way: "one", tail: b.id, head: a.id }
    : undefined,
});

const card = createCardGeometry({
  sideOf: (port) => (isInput(port) ? "left" : "right"),                       // which side of a card?
});
const geometry = createGeometryRegistry();
geometry.register("mixer", card);
```

- `compatible` returns `true` or the reason. The reason shows in the connect preview. It must give
  the same answer for `(a, b)` and `(b, a)`, because a wire can be dragged from either port, and it
  must be pure and fast, because it runs while the pointer moves. It replaces only the equal-type
  check; self-loops, duplicates and limits are still checked by the library.
- `kindOf` is asked only when the proposal names no kind. It must also answer the same for
  both orders; `kindFromSharedType` is a ready-made one that uses the shared `type`.
- `connectionDirection` names a tail and a head by their ports, both ways, or nothing. It is
  asked again only when the wire, its ports or their nodes change, and it is never stored, so a
  signature change turns a wire round without an edit. It must be pure and fast too.
- `sideOf(port, index)` receives a port record and its place in the node's port list. It answers
  `"left"`, `"right"`, `"top"` or `"bottom"` for that port, or nothing to use the default. Ports of
  one side keep model order.

You write `sideOf` once. A geometry registry takes a fallback geometry that every node type without
its own registration uses, so one card serves all of them:

```ts
const geometry = createGeometryRegistry(card);   // every node type uses this card
geometry.register("clock", createImageSymbolGeometry({ paintedMargin: 6 }));   // except this one
```

The dataflow layer's `card()` is such a card, with `sideOf` already written for inputs and
outputs.

## Placement and orientation

A placement is a point on the node and an optional orientation:

```ts
placement: { x: 1,   y: 0.5, orientation: 0 }     // right of the box, halfway down; wires leave right
placement: { x: 0.5, y: 1,   orientation: 90 }    // bottom of the box; wires leave downward
placement: { x: 0.9, y: 0.1, orientation: 45 }    // a diagonal pin
```

- `x` and `y` are fractions of the **bounding box** of the node's body, between 0 and 1. The body
  can have any outline, such as a circle or a polygon. A port sits wherever its point is, on the
  outline or inside it.
- A round body needs no special form: put the point on the circle and point the orientation
  outward.

```ts
// three pins around a round icon, 120 degrees apart (angles clockwise, 0 to the right)
const around = (deg: number) => {
  const r = (deg * Math.PI) / 180;
  return { x: 0.5 + 0.5 * Math.cos(r), y: 0.5 + 0.5 * Math.sin(r), orientation: deg };
};
ports: () => [
  { type: "thermal", placement: around(0) },
  { type: "thermal", placement: around(120) },
  { type: "thermal", placement: around(240) },
]
```

- **Angles** are degrees, clockwise as seen on screen: 0 points right, 90 points down. Node
  rotation counts quarter turns the same way.
- Without `orientation`, a port faces out of the edge of the body's box nearest its point.
- Port snapping (the view's `portSnapping` option, off by default) compares orientations: two
  ports may snap when the angle between them, the smaller way round (0 to 180), is at least
  `minAngle`, 45 by default. Ports that face the same
  way do not snap; opposite, perpendicular and diagonal pairs do. `minAngle: 0` lets all pairs snap.
  Snapping only puts ports together; the `holdToConnect` option connects them when they are held.
- **Defaults and sides assume a card-like body.** A port without a placement alternates left and
  right in model order, and the card's `sideOf` names `left`, `right`, `top` or `bottom`. For any
  other shape, give each port its own placement.

## The order of ports

The ports of a node are an ordered list, and the order is part of the data. Cards spread the ports
of a side in that order. The model has no query by side, because the side belongs to the geometry.
To find the ports of a side, filter the node's ports with your own `sideOf`.

Previous: [The layers](layers.md) | Next: [Applying it](applying-it.md)
