# Proposal

## Why

The word "decoration" is used for two different things, and nodes and wires treat them differently.
Before any more code is written, the vocabulary and the design need a discussion.

- **Nodes.** The scene layer draws, after the node painter, a selection outline and a row of round
  badges: an error or warning disc from the node's `status` field, a padlock disc while a drag is
  refused, and a fault marker when a painter throws. The code calls all of this "decorations". The
  set is fixed; an app can only choose the value of `status`.
- **Wires.** A selected wire gets a wider line in the selection colour, the reconnect cue is drawn
  by the interaction layer, and the preset painter has one flag, `arrowhead`, that draws an arrow on
  the second end. The routing requirement "Decorations without policy" promises labels, arrowheads,
  dashes and lanes, but only the arrowhead flag exists.

Two problems follow:

1. **Vocabulary.** Selection and the padlock are interaction feedback that the library owns. An
   arrow, a dot or a label is a look that an app chooses. Calling both "decorations" hides that
   difference, and the docs, the glossary and the code comments all do it.
2. **Direction.** The two ends of a connection now carry no order, so `arrowhead: true` draws on the
   end that was drawn last, not on the input. A dataflow app needs the arrow on the input end, and
   has no way to say so except writing its own connection painter.

## What this change settles

A decision on each of the open questions in `design.md`, written into the specs, and then the work
that follows from them. The first tasks are decisions, not code.

## Existing work to reuse or discard

A first design exists on shelved branches and is not part of any pull request: a
`ConnectionDecoration` with `at(connection, reader)` (which end or ends) and `draw(ctx, end, style)`,
a built-in `arrowDecoration(at)`, a `decorations` option on the preset connection painter, and a
demo that shows node badges and wire decorations. It was written before the vocabulary question was
raised. This change decides whether to adopt it, change it or drop it.

## Capabilities

### Modified Capabilities

- `routing`: the requirement "Decorations without policy" (labels, arrowheads, lanes).
- `canvas-view` and `interaction`: where selection and the other built-in feedback are described.

(The exact requirements are written after the decisions; see `tasks.md`.)

## Impact

`src/view/render/paint/decorations.ts`, `node-badges.ts`, the preset connection painter, the
glossary, the view guide, the architecture page, and the gallery demos.
