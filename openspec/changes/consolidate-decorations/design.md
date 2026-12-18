# Design

This page is for discussion. Each question has the options that came up and a leaning, not a
decision.

## What exists today

| Part | Drawn by | Decided by | Open to apps |
| --- | --- | --- | --- |
| Node selection outline | the scene layer, after the painter | the selection state | no |
| Node status disc (error, warning) | the scene layer | the node's `status` field | only the value |
| Node padlock disc | the scene layer | a refused drag | no |
| Painter-fault marker | the scene layer | a painter that throws | no |
| Wire selection (wider line) | the connection pipeline | the selection state | no |
| Reconnect cue | the interaction layer | the pointer over a wire end | no |
| Wire arrowhead | the preset connection painter | the flag `arrowhead` | on or off |

## Questions

### 1. Vocabulary

What is a "decoration"?

- **A.** Anything the library draws on top of an entity (today's code).
- **B.** Only a look that the app chooses and adds (an arrow, a dot, a label, a status disc). Selection,
  the padlock, the fault marker and the reconnect cue are called interaction feedback, and are part of the
  base mechanics.

Leaning: B. It matches who decides, and it lets the docs say what an app can and cannot change.

### 2. Nodes and wires side by side

Today nodes are data-driven and closed (a status string picks a fixed disc), and wires are code-driven
and open (in the shelved design, a list of objects). Options:

- **A.** Leave the asymmetry: node badges stay a fixed set driven by `status`.
- **B.** A node decoration with the same two members as the wire one (where on the node, and how to
  draw); the built-in status disc becomes one of them.
- **C.** Give wires a data-driven status too, like nodes.

A wire has no status or payload of its own (decided earlier), so C needs an app function. Leaning: A
now, B when an app needs its own node look.

### 3. Where on a wire

A decoration today names an end. A label or a badge in the middle of a wire needs a position along
the path (`"middle"` or a number from 0 to 1), text measuring, and room in the painted bounds so that
culling and picking do not clip it. The requirement "Decorations without policy" already promises
labels. Options: ends only; ends and a position along the path.

### 4. Which end gets the arrow

Because the ends carry no order, the library cannot know the input. Options:

- **A.** The decoration names the end through a function of the connection and the graph (the shelved
  design). The dataflow entry offers a ready function.
- **B.** A function-form `arrowhead` option on the preset painter (one flag for one design).
- **C.** The app writes its own connection painter.

Until this is decided, `arrowhead: true` draws on the second end, which is the end drawn last. The
dataflow docs say so.

Leaning (owner): what a port means is up to the application. The library offers only a hook that says
which end of a wire gets a look, as a function of the connection and the graph, and does not read
signatures itself. The dataflow entry may offer such a function, as one example. `arrowhead` is a
stopgap and goes away when decorations land, so that there is one way to draw an arrow. The same hook
would serve other directional looks, such as dashes that run along a wire.

### 5. Where it is injected

In the shelved design a decoration is a strategy object passed to the view's preset connection
painter, per wire kind through the painter registry. The scene is headless and knows only a painted-bounds
margin. Question: is that the right place, or should the scene know about decorations (for example to
size the painted bounds from them)?

### 6. Demo

A dedicated demo of what an app can and cannot change, with the vocabulary above: built-in feedback
(outline, padlock) named as such, and the decorations an app adds. The shelved demo is a start.

## Not decided here

Data stored on a connection for decorations (decided against earlier); theme-driven choice of
decoration per kind; more built-in shapes (dot, bar, diamond, tick). They wait for an app that asks.
