# The layers and how they stack

Audience: everyone new to the library. Draft for the change `port-signature`; it moves to
`docs/concepts/` when the change is implemented.

The library is a stack. Each layer knows only the layers below it, and the app plugs its own
rules in at fixed points. This page shows the stack and what each layer knows.

## The stack

```
  your app code                      your signatures, rules, node types, themes
  ─────────────────────────────────────────────────────────────────────────────
  dataflow (optional)                input and output ports, output-to-input rule,
                                     inputs left and outputs right
  ─────────────────────────────────────────────────────────────────────────────
  react                              the editor as a component
  view          view/advanced        canvas, tools, painters, theme, hover and menus
  ─────────────────────────────────────────────────────────────────────────────
  core                               model, edits and history, connection policy,
                                     geometry, routes, snapshots (no browser needed)
```

- **Core** is the general graph: nodes, ports, connections, groups. It has no idea what a port
  means. It runs without a browser, so every rule can be tested in a plain script.
- **View** draws a model and turns pointer gestures into edits. It reads a port's type (for the
  glyph and the theme), label, limit and placement, and it never reads a port's meaning.
- **React** wraps the view as a component.
- **Dataflow** is a second, optional layer. It is headless and depends on core only; an app imports
  it next to core.
  It gives the words input and output a meaning:
  which port may join which, how many wires an input takes, and where inputs and outputs sit on a
  card. Core, view and react never import it, and an app that does not need it pays nothing.

## What each layer knows about ports

| Layer | Knows | Does not know |
| --- | --- | --- |
| core | a port's `type`, `limit`, `placement`, `name`, `label`, and that it has a `signature` | what the signature means |
| view | the `type` (port glyph and theme), the `label`, the limit (a full port cannot start a wire) and the placement | input, output, direction |
| dataflow | a signature of the form `{ flow: "input" }` or `{ flow: "output" }` | what the app computes |
| your app | everything about its domain | |

The library never moves or computes data, with or without the dataflow layer. Values stay with
the app or its backend.

## Where the app plugs in

Each plug-in point is a separate registration, so changing one never touches another.

| You want to change | You give | To |
| --- | --- | --- |
| which ports may join | `compatible(a, b)` | the connection policy |
| how a new wire looks | `kindOf(a, b)` and a theme entry per kind | the policy and the theme |
| the shape of a wire | a router per kind | the route registry |
| the outline of a node | a geometry per node type | the geometry registry |
| where ports sit | a `placement` per port, or `sideOf` / `typePlacement` | the node type, the card or the image preset |
| how a node is drawn | a painter per node type | the painter registry |

## Composed, not inherited

The dataflow layer does not subclass the model. It supplies ready-made parts for the points above
(a policy, port specs, a card geometry, small readers) and the app passes them in:

```ts
import * as dataflow from "@paceholder/nodeeditor-js/dataflow";

const model = createGraphModel({ registry, connectionPolicy: dataflow.policy() });
geometry.register("mixer", dataflow.card());
```

Because the parts are plain objects and functions, an app can use one and replace another, or
write all of them itself. The contracts are TypeScript interfaces, and an interface can extend
another; there are no class hierarchies.

## Reading order

1. This page.
2. [Ports and connections](ports-and-connections.md): the records and what each field decides.
3. [Applying it](applying-it.md): examples for different domains.
4. [The rules of an app](rules-together.md): every rule hook, with short examples and all together.
5. [Design choices](design-choices.md): why it is built this way, and what was left out.
