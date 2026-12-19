# Tasks

## 1. Decide

- [x] 1.1 Settle the vocabulary and the test for what is a decoration
- [x] 1.2 Settle how nodes and wires relate (anchors, stacking)
- [x] 1.3 Settle positions on a wire (labels left to their own change)
- [x] 1.4 Settle direction (the connection direction policy)
- [x] 1.5 Settle where decorations are decided and drawn, node status, picking, ports, end dots

## 2. Specify

- [x] 2.1 Turn specs on for this change and write the delta specs: a new `decorations` capability, and changes to `node-types`, `canvas-view`, `routing` and `interaction`; verify `openspec validate consolidate-decorations --strict`

## 3. Core

- [x] 3.1 Node status as a record (level and optional message) through validation, snapshots, diffs, the node update command and fixtures, with tests
- [x] 3.2 The connection direction policy as a model option; the direction read through the graph reader, cached and recomputed only when the connection, its ports or their nodes change, with tests (none, one way, both ways, a signature change, undo)
- [x] 3.3 `dataflow.direction`, the rule from an output to an input. Verified by `src/dataflow/direction.test.ts`.

## 4. View decorations

- [x] 4.1 Decoration types, anchors and the registry of decoration painters (reach, detail class)
- [x] 4.2 The decoration policy option, the default policy (status border) and the per-entity cache with `invalidate(ids)`
- [x] 4.3 Placement and stacking on node and wire anchors; only the first decoration on a node too small for its row
- [x] 4.4 The scene layer draws decorations after the painters; culling and repaint grow by the largest reach; detail classes; the status border at the overview level
- [x] 4.5 Ready-made painters: the status border and the arrow at the head (ends named by port)
- [x] 4.6 A throwing decoration or direction policy is reported, leaves that entity undecorated until it changes, and the frame is painted. Verified by `decoration-cache.test.ts` and `decorations.browser.test.ts`.

## 5. Removals and mechanics

- [x] 5.1 Remove status discs and the badge row; the padlock becomes an icon inside the title area
- [x] 5.2 Remove the end dots, the `arrowhead` option and the always-on endpoints detail flag
- [x] 5.3 The point at the loose end of a dragged wire
- [x] 5.4 The wire being drawn takes its direction and decorations on a port that accepts it

## 6. Docs and demo

- [x] 6.1 Glossary, view guide, dataflow guide, architecture page and reference in the new vocabulary; demos that used `arrowhead`
- [x] 6.2 A decorations demo (directed, undirected and two-way wires, status border, a mark on a required port), with a light and a dark thumbnail

## 7. Finish

- [x] 7.1 Changelog, backlog, archive
