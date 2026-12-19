# Proposal

## Why

The word "decoration" is used for two different things, and nodes and wires treat them differently.

- **Nodes.** The scene layer draws, after the node painter, a selection outline and a row of round
  badges: an error or warning disc from the node's `status` field, a padlock disc while a drag is
  refused, and a fault marker when a painter throws. The set is fixed; an app can only choose the
  value of `status`, a free string of which only "error" and "warning" mean anything, with no place
  for a message. The disc sits half outside the body, so half of it counts as empty canvas.
- **Wires.** The preset painter draws a dot at both ends of every wire and has one flag,
  `arrowhead`, that draws an arrow on the second end. The two ends of a connection carry no order,
  so the arrow lands on the end drawn last, not on the input. The routing requirement "Decorations
  without policy" promises more, but only the arrowhead flag exists.

Selection and the padlock are library mechanics; an arrow or a status look is something an app
chooses. Calling both "decorations" hides the difference, and an app has no way to say which end of
a wire gets its arrow without writing its own connection painter.

## What Changes

- **Vocabulary**: library mechanics (selection, padlock, painter-fault marker, reconnect cue, the
  point at a dragged wire end, hover), painter content, style, and decorations (looks the app
  chooses through a decoration policy).
- **Node status (core)**: `status` becomes a record with a level (`"error"` or `"warning"`) and an
  optional message. **BREAKING** for documents that stored a status string.
- **Connection direction (core)**: a connection direction policy, its own model option, answers per
  connection: none, one way (a tail and a head, named by port) or both ways. It is evaluated from
  the connection and its first neighbours, cached, never stored, and read through the graph reader.
  Direction says which way a wire goes; it does not mean that anything moves along it. The
  dataflow entry, which owns the meaning of input and output, supplies the rule from an output to
  an input as `dataflow.direction`, so apps and the guides do not write it again.
- **Decorations (view)**: a decoration policy per view reads an entity and its first neighbours and
  returns decorations, each a painter key, an anchor and data. Decoration painters are registered
  by key; each declares its reach and which existing element it behaves like for the level of
  detail. Anchors: on a node, points inside the body, its outline and its ports; on a wire, each
  end by port, a fraction along it, and the path. Several decorations on one anchor stack in the
  policy's order. The scene layer draws decorations after the node and connection painters, so a
  custom painter cannot lose them. The app refreshes decorations that read outside data with
  `invalidate(ids)`. A policy is app code, so it is contained as a painter is: when the
  decoration policy or the direction policy throws for an entity, the view reports it, draws that
  entity without decorations and paints the rest of the frame.
- **Defaults**: the default policy draws a status border on a node's outline (solid in the error
  colour, dashed in the warning colour) at every detail level. A ready-made arrow painter draws a
  marker at the head of a directed wire.
- **Removed**: status discs and the badge row (the padlock becomes an icon inside the title area);
  the dots at both ends of every wire; the preset painter's `arrowhead` option.
- **Dragged wires**: the loose end of a dragged wire shows a solid point in a port's shape. A wire
  being drawn gets its direction, and its decorations, once the pointer is on a port that accepts
  it.

## Capabilities

### New Capabilities

- `decorations`: the decoration policy, anchors, stacking, decoration painters, reach and level of
  detail, the status border, and the connection direction policy.

### Modified Capabilities

- `node-types`: the node status record.
- `dataflow`: the connection direction from an output to an input.
- `canvas-view`: node badges become the status border and the padlock icon; level of detail keeps
  status visible at every level without discs; the selected-connection and end-dot looks.
- `routing`: "Decorations without policy" points to the decorations capability.
- `interaction`: the point at the loose end of a dragged wire.

## Impact

Core records, validation, snapshots and the node update command; a new direction module in core;
the scene layer, the overview painter, node badges and the preset connection painter in the view;
the connect and reconnect previews; the glossary, the view guide, the dataflow guide, the
architecture page and the gallery demos that use `arrowhead`.
