# Applying it to different problems

Audience: everyone who picks the layers for an app.

The same four things describe every editor: the **type** of a port, its **signature**, the
**kind** of a wire and the **rules** the app writes. Only the words change.

## 1. A dataflow editor

Nodes compute, wires carry values, inputs take one wire, outputs many.

Use the optional dataflow layer. It sets the signature, the limit, the side and the rule for you.

```ts
import { createGeometryRegistry, createGraphModel, createNodeTypeRegistry } from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

const registry = createNodeTypeRegistry();
registry.register({
  type: "mixer", label: "Mixer", defaultSize: { width: 140, height: 80 },
  ports: () => [
    dataflow.inputPort("number",  { name: "a",   label: "a" }),    // signature { flow: "input" }, limit 1
    dataflow.inputPort("number",  { name: "b",   label: "b" }),
    dataflow.outputPort("number", { name: "sum", label: "sum" }),  // signature { flow: "output" }
  ],
});

const model = createGraphModel({ registry, connectionPolicy: dataflow.policy() });
const geometry = createGeometryRegistry();
geometry.register("mixer", dataflow.card());     // inputs left, outputs right
// inputs on top: dataflow.card({ inputs: "top", outputs: "right" })

// reading the graph
for (const wire of model.reader.connections()) {
  const from = dataflow.outputOf(model.reader, wire);   // the end the value comes from
  const to = dataflow.inputOf(model.reader, wire);      // the end it goes to
}
```

The library does not run the graph. Your code walks it with the readers above and keeps the
values. The [dataflow guide](../guides/dataflow.md) has the details.

## 2. A schematic of physical components

Icons with fixed pins. A pin belongs to a domain (electrical, thermal, hydraulic), and the user
connects pins of one domain.

- The port `type` is the domain. `compatible` replaces the default match on type, so the rule
  checks the domain itself.
- The `signature` holds the rest: which end of a pair the pin is, the variables it carries.
- Each pin has its own `placement`, in fractions of the icon, and an `orientation` that is any
  angle.

```ts
type Pin = { end: "plus" | "minus"; vars: string[] };
const pinOf = (p: { signature?: unknown }) => p.signature as Pin | undefined;

registry.register({
  type: "resistor", label: "Resistor", defaultSize: { width: 60, height: 24 },
  ports: () => [
    { type: "electrical", name: "p", signature: { end: "plus",  vars: ["v", "i"] },
      placement: { x: 0, y: 0.5, orientation: 180 } },
    { type: "electrical", name: "n", signature: { end: "minus", vars: ["v", "i"] },
      placement: { x: 1, y: 0.5, orientation: 0 } },
  ],
});

const policy = createDefaultConnectionPolicy({
  // the answer is the same in either order
  compatible: (a, b) =>
    a.type !== b.type ? "the domains differ"
    : pinOf(a)?.end === pinOf(b)?.end ? "a plus joins a minus"
    : true,
  kindOf: kindFromSharedType,                  // wire kind = the shared domain
});
const model = createGraphModel({ registry, connectionPolicy: policy });
const theme: ThemeInput = {
  connectionKindOverrides: { electrical: { connectionColor: "#b33" }, thermal: { connectionColor: "#e80" } },
};
```

- Ports of different types can still meet, if `compatible` says so. A reduced port that has only
  some of the variables can join a full one.
- A wire stores no variables. The solver reads the shared ones from the two signatures.
- To show a pin's description (arrows, a charge sign), draw it in a popup at the port: the
  `hover` event names the port, and your code reads its signature from the model.

## 3. A diagram with typed relations

Boxes with relations between them, such as inheritance or composition.

- The wire's `kind` is the relation, and each kind has a theme entry and a router:

```ts
const policy = createDefaultConnectionPolicy({
  kindOf: (a, b) => relationOf(a, b),          // "inheritance", "composition"; same for (a, b) and (b, a)
});
const model = createGraphModel({ registry, connectionPolicy: policy });
const theme: ThemeInput = {
  connectionKindOverrides: { inheritance: { connectionColor: "#333" }, composition: { connectionColor: "#a33" } },
};
const routers = createRouterRegistry();
routers.register("inheritance", createOrthogonalRouter());
```

- Ports may have no signature at all, or one that says which end of the relation a port is.
- Which way a relation points is the model's
  [connection direction](../guides/view.md#connection-direction), read from the ports'
  signatures: a generalization points at the parent whichever end was drawn first. The view's
  decoration policy then draws what each end shows: an arrow at the head, a diamond or a
  multiplicity read from the end's signature.
- Text labels along a wire and a minimum number of connections are not offered yet.

## 4. A workflow or a dependency graph

Steps with links, where no port means anything.

- Nodes have one port or a few, all of one `type`, and no signature.
- The default rules are enough: same type, no duplicate, no self-loop. Cycles are allowed.
- Ports with no placement alternate between the two sides, or give each its own placement.

```ts
ports: () => [{ type: "step", label: "in" }, { type: "step", label: "out" }]
```

## Choosing

| If your editor has | Use |
| --- | --- |
| inputs and outputs that carry values | the dataflow layer |
| fixed pins on icons, several domains | `type`, a signature, `compatible`, placements |
| several kinds of relation | `kind` per relation |
| just boxes and links | the defaults |

When more than one applies, mix them. The model has one connection policy, so write one
`compatible` that sends each pair to the right rule. Decide by both ports, so the answer
stays the same for either order:

```ts
const policy = createDefaultConnectionPolicy({
  compatible: (a, b) =>
    dataflow.flowOf(a) || dataflow.flowOf(b)
      ? dataflow.compatible(a, b)      // inputs and outputs: the dataflow rule
      : physicalRule(a, b),            // the rest: your own rule
});
```

Previous: [Ports and connections](ports-and-connections.md) | Next: [The rules of an app](rules-together.md)
