# Design

This page records the decisions on decorations. What is left to other changes is listed at the
end.

## What exists today

| Part | Drawn by | Decided by | Open to apps |
| --- | --- | --- | --- |
| Node selection outline | the scene layer, after the painter | the selection state | no |
| Node status disc (error, warning) | the scene layer | the node's `status` field, mapped by a fixed function | only the value |
| Node padlock disc | the scene layer | a refused drag | no |
| Painter-fault marker | the scene layer | a painter that throws | no |
| Wire selection (wider line) | the scene layer | the selection state | no |
| Reconnect cue | the interaction layer | the pointer over a wire end | no |
| Wire end dots | the preset connection painter | always | no |
| Wire arrowhead | the preset connection painter | the flag `arrowhead` | on or off, on the end drawn last |
| Port glyph | the glyph registry, by port type | the port's `type` | yes |
| Wire colour, width, dash | the theme, by connection kind | the connection's `kind` | yes |

The last two rows already follow the shape this change wants: a fact about the graph (a type,
a kind) is decided by something the app can replace, and the look is keyed by that fact. The
connection kind is the model for it: the connection policy's `kindOf(a, b)` picks the kind from
the two ports, and the view maps the kind to a painter and theme values.

Two problems remain:

1. **Vocabulary.** "Decoration" is used for both the library's own feedback (selection, padlock)
   and looks an app chooses (an arrow, a status disc).
2. **Direction.** A connection's two ends carry no order, so `arrowhead: true` draws on the end
   drawn last, not on the input. A kind cannot fix this: a kind says what a wire is, not what
   each end is.

## 1. Vocabulary

Four kinds of thing are drawn on or around an entity:

| Kind | Who decides | Examples |
| --- | --- | --- |
| **Library mechanics** (interaction feedback) | the library, the same for every entity | selection, padlock, painter-fault marker, reconnect cue, the point at a dragged wire end, hover |
| **Painter content** | the painter of one node type or wire kind | a card's title, the picture of an image-symbol node, port labels |
| **Style** | the theme, keyed by type or kind | wire colour, width, dash; node fill |
| **Decoration** | the app, through the decoration policy | status border, progress ring, arrow, a "many" marker at a wire end, a label on a wire |

Selection is not a decoration: selecting objects and outlining them is a general mechanism of
the editor. Its colours stay theme values; its presence is not configurable.

### The test

Something is a decoration only when all four hold:

1. **The app chooses it.** Otherwise it is library mechanics.
2. **It applies to any node type or wire kind.** Otherwise it belongs to that type's painter.
3. **It is derived from data** (the model, or app state outside it). Nobody stores "draw an
   arrow here".
4. **It sits at an anchor** (see below: a place inside the body's corner or edge, the outline, a
   port, a wire end, the path), not in the body's own picture.

The test keeps the set small on purpose: most small icons on a node are painter content.

| Thing | Verdict |
| --- | --- |
| Selection, padlock, fault marker, reconnect cue, the point at a dragged wire end, hover | library mechanics |
| Title, an icon inside the body, port labels | painter content |
| Port glyph | glyph registry (unchanged) |
| Wire colour, width, dash | style (unchanged) |
| Error or warning border, processing icon, progress ring | decoration |
| Arrow, cardinality markers at wire ends, a label on a wire | decoration |
| The preset painter's end dots | removed (see below) |

### End dots and the dragged end

The preset connection painter's dots at both ends of every wire are removed. Ports already show
themselves, filled when connected and hollow when free, so the dots say nothing; the preset
connection painter draws only the line, and the detail flag that kept the dots at every level
goes with them. While a wire is dragged (a new connection or a pulled-off end), its loose end
shows one solid point in a port's shape and colours, the same point the grab cue draws on a wire
before an end is pulled off, so a grabbed end looks the same from hover to drop. That point is
library mechanics.

## 2. Direction

A port never names a look: no `"arrow"` appears in a port or its signature. A port's signature
says what the port means, in the app's own terms; the direction of a wire is deduced from that
meaning; an arrow is drawn from the direction only when a decoration asks for it.

Direction does not mean that anything moves along the wire. Data moving along it is one reason
for a wire to have a direction, not the definition. A static diagram has directed wires and
moves nothing:

```
  generalization:   [Dog] --------|>  [Animal]     tail at the subclass, head at the superclass
  dependency:       [Ui]  - - - - ->  [Service]    tail at the dependent, head at what it uses
  state machine:    (Idle) ---------> (Running)    tail at the source state, head at the target
  dataflow:         [Gen] ---------->  [Scope]     tail at the output, head at the input
  association:      [A]   <---------> [B]          both ways
  physical wire:    [Pipe] ---------- [Pump]       none (physical-system schematic)
```

The dataflow row belongs to the dataflow entry, which already owns input and output:
`dataflow.direction` gives a wire between an output and an input one way from the output, and any
other wire none. An app that imports the entry does not write the rule again.

```
  port signature        connection direction          decoration policy         painter
  (meaning, the     --> evaluated from the wire   --> "the head gets a      --> arrow, chevron,
   app's own JSON)      and its first neighbours      direction marker"         nothing
                        none, one way, both ways
```

Direction is an **evaluated property** of a connection, given by the **connection direction
policy**:

- **Its own model option**, next to the connection policy and independent of it. The connection
  policy answers "may these two ports meet, and as what kind", once, when a wire is proposed;
  the direction policy answers "which way does this wire go", on every read, about wires that
  exist. An app replaces either without touching the other.
- **Worked out on demand, never stored.** Nothing to save, copy or undo; when a port's signature
  changes, the direction follows.
- **Given by the app** as a function of the connection and its first neighbours (its two ports
  and their two nodes). The library never reads signatures and ships no single answer: what
  direction means is the app's. The docs show examples side by side (dataflow, generalization,
  state transitions); whether an optional entry also ships its example is a packaging choice,
  not part of the concept.
- **Three answers.** None (undirected), one way (a tail and a head, each named by its port), both
  ways (a two-way association: a head at each end).
- **One answer for many readers.** Arrows, moving dashes ("running ants") and, later, a graph walk
  all read the same value instead of each deducing it. A reader decides what "both ways" means
  for it: an arrow policy draws two heads; moving dashes may draw none.
- **Cached** per connection and recomputed only when something it reads changes (the connection,
  its ports, their nodes). The neighbourhood limit is what makes this exact.
- **In core**, because it is meaning, the same in every view of the model, and needed by work that
  is not about looks.
- **Ends named by port, with neutral words.** Tail and head, never "from" and "to" or "sends",
  which suggest that something moves.

Sketch (names not final):

```ts
// core
type ConnectionDirection =
  | { readonly way: "one"; readonly tail: PortId; readonly head: PortId }
  | { readonly way: "both" };
type ConnectionDirectionPolicy = (
  connection: ConnectionRecord,
  neighbours: ConnectionNeighbours, // its two ports and their two nodes
) => ConnectionDirection | undefined; // undefined: no direction

createGraphModel({ connectionPolicy, connectionDirection: myDirectionPolicy });
reader.directionOf(connectionId): ConnectionDirection | undefined;
```

### The wire being drawn

While a connect gesture runs, the wire has one end on a port and one at the pointer; there is no
connection to ask about. Its direction is asked once the pointer is on a port for which the
connection policy gives a plan, about the proposed wire between the two ports, and the decorations
appear then; over empty space it has none. This is the rule the dragged wire's colour already
follows (it takes its kind's colour once the pointer is on such a port). A reconnect gesture
moves a wire that exists, so it keeps the wire's direction from the first frame.

Possibly later, not promised: the policy also answers for a single port ("this port would be a
tail"), so a wire dragged from it shows its direction at once.

## 3. Two sources for the looks of a wire

Not everything at a wire end is direction. A UML composition diamond sits on the end of the
whole, and a cardinality ("1", "0..*") belongs to one end: these are **end roles**, read from the
port at that end, and they exist on undirected wires as well. The decoration policy of a wire
therefore reads two things:

```
                         +--> direction (tail, head)  --> arrow, chevron at the head;
  connection direction --+    from the direction           moving dashes along the path
  policy (core)               policy, evaluated

  the port at each end -----> end role                 --> diamond, "1..*", crow's foot,
  (its signature, read        read by the decoration        at the end of that port
   by the decoration          policy from the
   policy)                    neighbourhood
```

- **Direction** is about the wire as a whole and decides looks that depend on which way it goes:
  a marker at the head (or at both heads), moving dashes along the path in that direction.
- **The end role** is about one end on its own and decides looks that belong to that end whatever
  the direction: a diamond, a cardinality, a crow's foot. It is not a library concept: the
  decoration policy reads it straight from the port at that end, as the app defines it.
- **Both can mark the same end**, and stack there in the order the policy returns (see anchors
  below): an arrow at the tip, then a "many" marker.
- **Neither is stored** on the connection, and neither changes validity or the kind.
- The kind still sets the wire's style (colour, width, dash) and may feed the decoration policy
  too, for looks along the whole wire (a bus width tick).

## 4. Anchors and stacking

An **anchor** is a named place on an entity where decorations attach. The view works out its
position each frame from the geometry, so it follows a node that moves, turns or mirrors, and a
wire that is rerouted. Nodes and wires have the same two sorts of anchor: points, and the whole
shape.

```
  NODE ANCHORS (inside the body)            WIRE ANCHORS

  +--------------------------------+        end at port A                 end at port B
  | top-left     top-edge top-right|           *----------*-------------->*
  |  *              *            * |           ^          ^               ^
  |                                |        the end      along(0.5)     the end
  | left-edge          right-edge  |        on port A    a fraction     on port B
  |  *                           * |                     of the length
  |  *              *            * |
  | bottom-left  bottom-edge  b-r  |        whole: the path (moving dashes)
  +--------------------------------+
  whole: the outline (a status border)
  and: at one of its ports
```

- **Node points are inside the body**, a fixed few pixels in from the corner or edge; on a card
  the top corners fall in the title area, which is normally empty. A decoration inside the body
  covers no other node and needs no picking of its own (section 7). How this looks on
  image-symbol nodes, where a mark covers part of the picture, is checked in the demo.
- **The outline** of a node and **the path** of a wire are the anchors for looks along the whole
  shape: a status border, moving dashes.
- **A wire end is named by its port**, never by "first" or "second", so the order in which the
  ends were drawn never reaches the API.
- **Several labels per wire** are possible, each at its own anchor (one at `along(0.5)`, a role
  name near each end); labels themselves are left to a change of their own.
- **Stacking.** Several decorations may name one anchor. Each anchor has one fixed layout rule,
  so they never overlap, and the order is the order the policy returns, never an incidental
  iteration order:

```
  node corner (inside): a row inward        wire end: a stack inward along the wire

   | [lock][a][b]  |                        ----||---<*   arrow at the tip, then a bar
   |   next one -->                              <--  next one here
```

  The padlock stays library mechanics: an icon without a disc, first in the top-right row of the
  title area.
- Sizes are constant on screen unless a decoration painter says otherwise; a wire-end marker
  scales with the wire width.
- On a node too small for its row, only the first decoration is drawn.

## 5. The decoration policy

```
  CORE (one per model)                       VIEW (one per view)
  connection policy --> kind                 painters by kind ---------> line
  direction policy --> tail and head        decoration policy --------> [decoration at anchor]
  records, status                            decoration painters ------> pixels, after the painter
        ^                                           |
        +------- reads the first neighbours --------+
```

- **It reads only the first neighbours.** For a wire: the connection, its two ports,
  their two nodes, and the evaluated direction (section 2). For a node: the node, its ports and the
  connections on those ports. Never the whole graph, so a change invalidates exactly the
  decorations that read it, which the live-update budget (1,000 decorations changing 30 times a
  second) needs.
- **It lives in the view**, one per view, next to the painter registries. A minimap
  shows no arrows; a debug view may show more than the main view. It is still a pure function,
  testable without a browser.
- **The scene layer draws decorations**, after the node or connection painter, for nodes
  and wires alike. A custom painter cannot lose them.
- **Each decoration painter declares its reach**, the farthest it draws from its
  anchor, in screen pixels or world units. Each view enlarges its own culling area and repaint
  boxes by the largest reach of its painters. The geometry scene, shared by all views of a
  model, stays untouched. Inside-the-body node decorations reach nothing; arrows and wire-end
  marks do.
- **Each decoration painter declares which existing element it behaves like** and
  follows that element's detail thresholds, so the theme's existing tokens drive decorations
  too and the policy never sees the zoom (its cached answers stay valid while zooming):

  | Behaves like | Shown while | Examples |
  | --- | --- | --- |
  | icon | node icons are shown | processing icon |
  | port circle | the zoom is above the port-hiding threshold | arrow, end markers, a mark at a port |
  | title | titles are shown | a signal name on a wire |
  | secondary text | port labels are shown | "1..*", "/8" |

  The status border is the exception: errors and warnings stay visible at every level, the
  overview level included, where the border is one more batched stroke.
- **Output is plain data**: a list of `{ key, anchor, data }`. The key selects a
  decoration painter from a registry, as a kind selects a connection painter. A new look is a new
  registration; a new rule is a new policy or one that wraps the default. Nothing in core, the
  node painters or the connection painters changes (open-closed).
- **The built-in status look becomes a default.** The default policy's node rule maps
  the node status to a status border (section 6); an app replaces the rule or the painter.
- **Data from outside the model** (a running computation, live values) is read through
  the app's closure, and the app calls an `invalidate(ids)` on the view when it changes.
- **A throwing policy is contained like a painter.** The decoration cache, the only caller
  of both policies in the view, keeps an empty list for the entity at the records it read and
  throws the error once; the layer reports it through its fault (the `paint-error` event). The
  policy is asked again only when one of those records changes or the entity is invalidated, so a
  failure is reported once, not on every frame. A direction policy that throws counts as no
  decorations for that connection.

## 6. Node status

**The record.** Core replaces the free `status` string with a level and an optional message:

```ts
readonly status?: {
  readonly level: "error" | "warning";
  readonly message?: string; // for a tooltip
};
```

No status means valid. The fields are general: a node that runs a script which fails, a plugin
that does not load, a missing image, a bad parameter of a part all have an error without any
computation. Status stays part of the document: saved, synced through the adapter, updated on its
own. Whether a status change enters the undo history (probably not: nobody did it by hand) is
settled with the specs.

**Not in core:** processing state (up to date, running, waiting, failed, partial) and progress
belong to whatever computes, the app or an optional entry. They are running state, change many
times a second and are never saved, so they reach the screen through the decoration policy's
outside-data path, never as patches.

**The look.** No status discs: a disc on a corner reads as an unclear mark, and it stuck half out
of the body. The default look is a **status border** on the node's outline: the error colour and
solid for an error, the warning colour and dashed for a warning, so the two differ without colour.
It is drawn at every detail level. An app may still draw a disc of its own as a decoration.

## 7. Picking

Nothing new. Node decorations sit inside the body and wire decorations on the path, so a press or
hover on one is a press or hover on its node or wire. An app shows `status.message` as the node's
tooltip from the existing hover event. Decorations are not entities and have no gestures of their
own.

## 8. Ports

A port's look per domain is its glyph, registered by port type (an electrical, hydraulic or
signal port each with its own shape); a glyph painter is app code and may read the port's
signature. A mark that applies to ports of any type (a required port with no wire, a deprecated
port) is a **node decoration at a port anchor**: the node's policy sees its ports and their
connections. Such a mark behaves like a port circle and disappears with the ports when zoomed
out. Ports do not become a third decorated entity; they may later if many port looks appear.

## 9. Use cases checked against the design

| Use case | Source | Anchor | Fits |
| --- | --- | --- | --- |
| Arrow at the head of a directed wire (dataflow, dependency, state transition) | direction | end at the head's port | yes |
| Hollow triangle at the superclass end of a generalization | direction | end at the head's port | yes |
| Arrows at both ends of a two-way association | direction: both ways | both ends | yes |
| No arrow on an undirected wire | direction: none | none | yes |
| Moving dashes in the direction of the wire | direction | the whole path | needs an animated decoration (reduced motion honoured); none for both ways |
| Composition diamond at the end of the whole | end role (that port's signature) | end at that port | yes, also on an undirected wire |
| Database diagram: "one" and "many" markers | end role (each port's signature) | end at that port | yes, stacked with an arrow if any |
| Error or warning with a message | node `status` | the outline | yes; the message as the node's tooltip |
| A script or plugin node that fails | node `status` | the outline | yes; no computation involved |
| Processing icon, progress ring | app state outside the model | a corner, inside | yes, through the outside-data path |
| Marker on a required input with no wire | the port and its connections | at that port | yes (a node's neighbours include its connections) |
| Bus width tick ("/8") or signal name on a wire | kind or signature | along(0.5) | later: labels are a change of their own |
| A domain's own port shape | port type | (glyph, not a decoration) | glyph registry, unchanged |
| Selection outline | selection | (not an anchor) | library mechanics, outside this design |

## Left to other changes

- **The styling change that sets the editor look**: the selection border, and glyph painters
  receiving whether a port is connected or free.
- **Connection labels** (a backlog idea): text at `along(t)` and near the ends, several per
  wire, with measuring, a halo and declared reach.

## Not decided here

Data stored on a connection for decorations (decided against earlier); theme-driven choice of
decoration per kind; more built-in shapes (dot, bar, diamond, tick). They wait for an app that
asks.
