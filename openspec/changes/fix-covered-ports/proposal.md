## Why

The view painted every node body and then every port, so the ports and port labels of a
node showed through a node lying on top of it, and picking ranked every port above every
node, so a hidden port could be pressed.

## What Changes

- With the default layer order, each node is painted together with its own ports, so it
  covers the ports and labels of the nodes beneath it.
- Picking leaves out a port whose center lies inside a node painted above its own node.
- A layer order that places ports elsewhere than directly after nodes keeps the port layer
  as one layer, and no node covers its ports.
- At the overview detail level nodes are drawn in batches and ports, where a theme keeps
  them there, stay one layer above them.

It also dropped a dragged node back under the nodes painted after it on release, where its
visible parts could be too small to press again.

- Selected nodes are drawn and picked above the others, as view state only.
- The geometry scene takes an optional `raised` predicate for this.

## Capabilities

### Modified Capabilities
- `canvas-view`: a node covers the ports of the nodes beneath it,
  and selected nodes lie on top.

## Impact

- `core` scene: picking, and a `nodesCoverPorts` property on the scene.
- `view` scene painter; port painting moves to its own file.
- One canvas save and restore per node with ports, where there was one per frame.
