# Proposal

## Why

After `port-signature` the library has no input and no output. A port carries a free
`signature`, a connection has two neutral `ends`, the default policy takes an app function
`compatible`, and the card takes `sideOf`. That serves schematics, diagrams and workflows, but
the commonest editor, values that flow from outputs into inputs drawn left to right, now takes
more code than before: every such app writes the same signature, rule, limit and side function.
The demos already carry a local stand-in for it.

## What Changes

- A new optional entry point `@paceholder/nodeeditor-js/dataflow` that gives the words input and
  output a meaning, built only from the public names of the core entry point:
  - `inputPort(type, options)` and `outputPort(type, options)`: port specs with the signature
    `{ flow: "input" }` and a limit of one, or `{ flow: "output" }` and no limit.
  - `policy(options)`: the default connection policy with the dataflow rule as its
    `compatible`: equal types, one output and one input, in either order drawn. `compatible`, the
    rule itself, for an app that mixes it with its own rule.
  - `card(options)`: the card geometry with inputs on the left and outputs on the right, or on
    any two sides, and a vertical layout.
  - `outputOf`, `inputOf`, `inputsOf`, `outputsOf`, `flowOf`: readers over the graph.
- The entry point has no side effects at import time and needs no DOM. Core, view and react
  never import it, and no core hook is added for it.
- The demos use it in place of their stand-in, and the concept pages written for
  `port-signature` move into `docs/concepts/`.

## Requirements

Added (new capability `dataflow`):

- Optional dataflow entry point
- Dataflow connection rule
- Dataflow port helpers
- Dataflow card sides
- Dataflow readers
- Core stays free of dataflow

Modified:

- `packaging`: ESM package with typed entry points (a fifth entry point that depends on core
  only and that no other entry point imports).

## Out of scope

- Moving, computing or scheduling values. The library never runs a graph.
- A port look by flow (arrows, input and output glyphs).
- Pulling a wire off a full input needs nothing new: the view already does it for any port at
  its limit, and an input has a limit of one.
- The other port-signature tasks that are not about this layer.

## Impact

New `src/dataflow/`, `package.json` exports, `tsup.config.ts`, the layer table in
`src/architecture.test.ts`, the entry-point and packaging checks under `scripts/` and
`src/view/entry-points.test.ts`, the demo aliases, the demos that modelled flow, `README.md`,
`AGENTS.md`, `docs/`.
