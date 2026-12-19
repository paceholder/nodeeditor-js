# Design choices

Audience: everyone who wonders why the port model looks like this, and contributors who change it.

The aim is a general node editor with extension points for any shape, any port location and
direction, and any matching rule, where the defaults are simple and behave like a plain editor.

## What was chosen, and why

| Choice | Reason |
| --- | --- |
| A port has an optional **signature**: any JSON value that the library never reads | Apps describe ports in very different ways: a word, a pair, a domain with several variables and a sign. One open value covers all of them; a field per need would not. It reuses the payload type, so storage, copy, undo and diff need no new code. |
| `type` stays a **plain string that the library reads** | The default match, the port look and a wire's kind all need it. If it lived inside the signature the library could not read it. |
| **`compatible(a, b)`** replaces the type check | Ports of different types must be able to meet. The generic checks (self-loop, duplicate, limit) stay with the library, so an app does not write them again. |
| `compatible` is **symmetric, pure and fast** | A wire can be dragged from either port, and the function runs while the pointer moves. |
| A connection has **two neutral ends** | A fixed order would be a dataflow idea. The dataflow layer reads the direction from the signatures (`outputOf`, `inputOf`). |
| **Direction is a policy of the model**, worked out and never stored | Arrows need to know which end is the head, but the ends stay neutral. The app answers from the two ports and nodes, so a signature change turns a wire round with no edit and undo turns it back. The dataflow layer has the output-to-input rule, `dataflow.direction`. |
| **Decorations come from a view policy** and are drawn by painters in a registry | A status border, an arrow or a mark on a port follow a rule over the data, not one node type, so they are neither a node painter's nor the theme's. Each view may decorate one model differently. |
| A port has an optional **name**, unique within the node | Code finds a pin by name, and the id stays the identity. It follows the same path as the label. |
| **No data on a connection** | With one end fixed, the other end reads that port's signature. Values that travel belong to the app or its backend. |
| A placement is **a point and an orientation in degrees** | Any shape and any angle with one form. Cards add `sideOf`, which names a side for any port. |
| **Cards keep a fixed row pitch** and symbols use fractions | A stretched card keeps its ports level, so they snap. A symbol that scales moves its pins with it. |
| **A signature change rebuilds** the node's geometry | A placement rule that reads the signature then takes effect at once. |
| Dataflow is an **optional layer built from public parts** | The general editor serves schematics, diagrams and workflows too. Input and output, one wire per input and inputs left of outputs live in one place, `@paceholder/nodeeditor-js/dataflow`, and an app that does not import it pays nothing. |
| **Composition, not inheritance** | An app can take one part and replace another; each part is testable alone. |
| `signature` is **one word with two sizes** | Later, composite ports describe a socket with several typed members. That description is a signature the library does read; the plain one is its opaque case. |

## What was left out, and why

| Left out | Reason |
| --- | --- |
| A port `role`, `tag` or `polarity` | Each promises a meaning, hints at two values or at text, or clashes with a word already in the code. |
| `direction` as a field of a port or a connection | A stored direction goes stale when a signature changes and makes the library act on flow. The model's direction policy answers instead. |
| Data on a connection | See above. |
| Sides and an angle around the body in a stored placement | A point with an orientation covers every shape; `sideOf` covers the common rows of a card. |
| Absolute port positions | The card's fixed pitch keeps ports level, and symbols want fractions. |
| One object that bundles matching, look and placement | It joins contracts that are meant to stay separate. Three small functions do the job. |
| A separate port-geometry contract | A custom geometry already does it; the presets take functions for the simple case. |
| A look for a port chosen by its signature in the library | The library never reads a signature. An app's decoration policy may put a mark on a port from it, and different type values or a custom port glyph painter change the glyph itself. |
| A wire shape chosen per wire | Shape follows the wire's kind today. It can come later if an app asks. |
| Members and mappings stored on a wire | That is the composite-port work, built on the same signature. |

## What it costs

- The meaning of ports is the app's work: a schematic or a diagram writes its own `compatible`,
  sides and placements. Only inputs and outputs come ready-made, in the dataflow layer.
- A signature has the type of any JSON value, so the app narrows it before reading a field and a
  typo fails silently. Write one type and one reader function per app.
- There are more words to tell apart: type, kind, signature, direction, route. [Ports and
  connections](ports-and-connections.md) has a table for that.

Previous: [Geometry](../reference/geometry.md) | Next: [Releasing](../contributing/releasing.md)
