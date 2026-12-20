# Guide: dataflow

Audience: application developers whose nodes have inputs and outputs.

This page answers how to build an editor where values flow from outputs into inputs, with
the optional entry point `@paceholder/nodeeditor-js/dataflow`. The core library has no
input and no output: a port carries a free [signature](../glossary.md#signature), and the app
decides what it means. The [dataflow layer](../glossary.md#dataflow-layer) gives the two words
their usual meaning, built only from parts that core already offers. It never moves or
computes values; your app code does that.

## 1. What the layer gives

| Name | What it is | Core part it sets |
| --- | --- | --- |
| `inputPort(type, options)` | a port spec with the signature `{ flow: "input" }` and a limit of one | a port's `signature` and `limit` |
| `outputPort(type, options)` | a port spec with the signature `{ flow: "output" }` and no limit | a port's `signature` and `limit` |
| `policy(options)` | the default connection policy with the dataflow rule | the policy's `compatible` |
| `compatible(a, b)` | the dataflow rule alone, to mix with your own | |
| `card(options)` | a card geometry with inputs on one side and outputs on another | the card's `sideOf` |
| `outputOf`, `inputOf` | the output end and the input end of a connection | |
| `inputsOf`, `outputsOf` | the input ports and the output ports of a node | |
| `flowOf(port)` | `"input"`, `"output"` or `undefined` | |

The names are short and read well with a namespace import, which is the intended style:
`import * as dataflow from "@paceholder/nodeeditor-js/dataflow"`, then `dataflow.policy()`,
`dataflow.card()` and `dataflow.compatible`.

The options of the port helpers set `name`, `label`, `limit`, `placement` and extra
signature fields: `inputPort("image", { signature: { socket: "rgb" } })` has the signature
`{ flow: "input", socket: "rgb" }`. The options never change `flow`.

The rule, in words:

- The two ports have the same `type`.
- One is an output and the other an input, in whichever order the wire was drawn.
- Two ports without a flow join each other; a port with a flow never joins one without.
- Two inputs or two outputs are refused. The reason names both ports by their label (else
  their name, else their ID) and says what is wrong, for example
  `"a" is an input and "in" is an input: an input does not join an input`. The rejection
  code is `incompatible`.

Self-loops, duplicates and limits are the default policy's checks, so a second wire into an
input is refused as `capacity-exhausted`, and `policy({ selfLoops: true })` or
`policy({ parallel: true })` turn those checks off as they do for the default policy.
Cycles through different nodes are allowed.

## 2. A left-to-right editor

```ts
import { createGeometryRegistry, createGraphModel } from "@paceholder/nodeeditor-js";
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

const model = createGraphModel({ connectionPolicy: dataflow.policy() });
model.registry.register({
  type: "mixer", label: "Mixer", defaultSize: { width: 140, height: 80 },
  ports: () => [
    dataflow.inputPort("number", { name: "a", label: "a" }),
    dataflow.inputPort("number", { name: "b", label: "b" }),
    dataflow.outputPort("number", { name: "sum", label: "sum" }),
  ],
});
const geometry = createGeometryRegistry(dataflow.card());   // inputs left, outputs right
```

Mount the view with this model and geometry as in [the view guide](view.md). The user then
gets:

- inputs on the left of each card and outputs on the right, in the order the node type lists
  them;
- a wire from an output to an input, drawn from either end;
- a cross and the reason on a port that may not join;
- one wire per input; with the view's `reconnect` interaction option on, a press on a full input
  pulls its wire off, as for any port at its limit (see
  [reconnecting](view.md#reconnecting-a-wires-end)).

The connection keeps its ends in the order drawn. Read which end is which with the readers
in section 4, never from the order.

For an arrow at each wire's input, give the model the dataflow
[connection direction](view.md#connection-direction), `dataflow.direction`, read from the
ports' flows, and draw
arrows at the heads with the view's decoration policy:

```ts
import { arrowsAtHeads, defaultDecorations, mountView } from "@paceholder/nodeeditor-js/view";

const model = createGraphModel({
  connectionPolicy: dataflow.policy(),
  connectionDirection: dataflow.direction,
});
mountView(container, {
  model,
  decorations: { ...defaultDecorations, connection: arrowsAtHeads },
});
```

The arrow is at the input whichever end the wire was drawn from.

## 3. Other sides

`card()` takes the sides and every option of `createCardGeometry`:

```ts
dataflow.card({ layout: "vertical" });                 // inputs on top, outputs at the bottom
dataflow.card({ inputs: "top", outputs: "right" });    // inputs on top, outputs on the right
dataflow.card({ inputs: "right", outputs: "left" });   // right to left
dataflow.card({ rowPitch: 30, sideOf: () => "bottom" });
```

A port without a flow goes to the `sideOf` you pass, if any, else to the card's default:
such ports alternate between the two sides of the layout. A port with a `placement` of its
own keeps it.

### Image symbols

`card()` is for cards. An image symbol places each pin by its own `placement`, or, for a pin
without one, by the preset's `typePlacement(port, index)`; without either, unplaced pins
alternate sides like on a card. To put inputs left and outputs right on a symbol, read the
flow there:

```ts
createImageSymbolGeometry({
  typePlacement: (port) =>
    dataflow.flowOf(port) === "input" ? { x: 0, y: 0.5 } : { x: 1, y: 0.5 },
});
```

This puts every input at the middle of the left edge, so it suits a symbol with one input and
one output; a symbol with more pins gives each its own `placement`, which wins over
`typePlacement`. The library adds no option for this.

## 4. Reading the graph

The library does not run the graph. Your code walks it and keeps the values:

```ts
const { reader } = model;
for (const wire of reader.connections()) {
  const from = dataflow.outputOf(reader, wire);   // { node, port } where the value comes from
  const to = dataflow.inputOf(reader, wire);      // { node, port } where it goes
  if (from && to) feed(from, to);
}
for (const node of reader.nodes()) {
  const inputs = dataflow.inputsOf(reader, node.id);    // in the node's port order
  const outputs = dataflow.outputsOf(reader, node.id);
}
```

`outputOf` and `inputOf` return `undefined` for a wire that has no such end, such as a wire
between two ports without a flow.

## 5. Mixing with your own rule

A model has one connection policy, so an editor that has inputs and outputs and also ports
of its own writes one `compatible` that sends each pair to the right rule. Decide by both
ports, so the answer is the same for either order:

```ts
import { createDefaultConnectionPolicy } from "@paceholder/nodeeditor-js";

const connectionPolicy = createDefaultConnectionPolicy({
  compatible: (a, b) =>
    dataflow.flowOf(a) || dataflow.flowOf(b)
      ? dataflow.compatible(a, b)     // an input or an output: the dataflow rule
      : physicalRule(a, b),           // two ports of your own: your rule
});
```

The same goes for sides: pass your own `sideOf` to `card()` for the ports without a flow.
[Applying it](../concepts/applying-it.md) shows other domains, and
[the rules of an app](../concepts/rules-together.md) lists every rule hook.

Previous: [The view](view.md) | Next: [Theming](theming.md)
