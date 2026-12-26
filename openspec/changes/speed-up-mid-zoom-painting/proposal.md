# Proposal

## Why

At a mid zoom (0.4), where several hundred nodes are visible with all their ports, painting
one frame of a 10,000-node graph takes most of the 16.7 ms a 60 Hz display allows, and the
owner's team sees dropped frames. A new profile shows work that is repeated every frame
although nothing changed, and drawing that nobody sees.

## What Changes

- The model answers directly whether a port is connected (`isPortConnected` on
  `GraphReader`), so painting the ports of a node builds no list of its connections.
- The canvas state is saved a second time only for nodes that have something drawn over them:
  a selection, a decoration, a padlock or an error.
- A wire whose kind has no painter of its own is drawn by the preset painter: a plain line,
  without the two dots at its ends that the preset already dropped.
- Panning reuses the last search for visible entities while the view stays near it, instead
  of searching the whole index again in every frame.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `performance`: painting ports asks for no connection lists; panning reuses the last search.
- `canvas-view`: the rule against dots at connection ends covers every built-in painter.

## Out of scope

- The contract of node and connection painters: each call keeps its own `save` and `restore`.
- Drawing port marks in batches by colour. Both are considered again after this change's
  final measurement.

## Impact

`isPortConnected` is a new member of the public `GraphReader`. An app that implements the
interface itself, instead of wrapping the model's reader, has to add it.
