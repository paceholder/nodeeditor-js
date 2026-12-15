# Backlog

Ranked list of open changes and queued ideas. Each change name links to its proposal
under `openspec/changes/`; an idea gets a proposal before work starts. Update this list whenever a
change is proposed, reprioritized, finished or archived.

## Open changes

| # | Change | Open tasks | Next step |
| - | ------ | ---------- | --------- |
| 1 | [`connection-drawing-polish`](changes/connection-drawing-polish/proposal.md) | 10 of 10 | Ready to start: the connection being drawn takes the colour of its kind, the validator sees the replaced connection, a ring marks the end of the solid part of a wire that can be pulled off (a patch release) |
| 2 | [`add-docking`](changes/add-docking/proposal.md) | 10 of 10 | Ready to start; the first app that uses the editor declined it for now |
| 3 | [`add-host-integration-checks`](changes/add-host-integration-checks/proposal.md) | 25 of 25 | Ready to start; rename it first |
| 4 | [`cache-picking-polylines`](changes/cache-picking-polylines/proposal.md) | 9 of 9 | Owner decides the thresholds |
| 5 | [`fix-safari-clipboard`](changes/fix-safari-clipboard/proposal.md) | 16 of 16 | Owner decides the scope; needs a real Safari (see the Safari item under Drawing and theming) |
| 6 | [`close-archive-gaps`](changes/close-archive-gaps/proposal.md) | 19 of 19 | Needs a reference machine and memory ceiling |
| 7 | [`add-keyboard-navigation`](changes/add-keyboard-navigation/proposal.md) | 15 of 15 | Owner approval (widens the accessibility decision, which is postponed) |

## Ideas

Ranked in groups; within a group roughly in order, as plain bullets so a move never renumbers the rest. Each needs a proposal first.

### Next: fixes and checks

- A painter that always throws is retried every frame and its node gets no error state (a bug found in the spec audit)
- Very long chains: a 20,000-node chain must not overflow the stack in diffing, route invalidation, change events, group nesting or undo; add tests with that size
- Icon cache memory outside the budget (tinted variants make it larger)
- Split the files over the size rule

### Schematic editing

- Ports with a role and a side that the app chooses, with the connection rules in one optional entry point (the design is on the branch `design-separate-dataflow`; the owner decides five points first)
- Collapsed connections: two ports of chained components that touch directly are joined without a drawn wire, so a chain of physical components reads as one run (needs the ports with a role first)
- Port-aligned snapping; alignment guides while moving
- Connection routes: easier editing of orthogonal wires (needs discussion), waypoints, wire jumps at crossings, obstacle avoidance
- Several wires between the same two ports drawn with parallel offsets (not built; check what happens today)
- Connection kind from the port's `typeKey` (needs discussion)
- Replace a node, keeping compatible connections

### Drawing and theming

- A `themeKey` prop on the React `NodeEditor` (live, like `locked`): when it changes, the view reads its CSS properties again after the commit; replaces the app's bridge component that calls `refreshTheme()`; goes into the next patch with the connection drawing polish
- A view-level asset registry (`register` by content key, idempotent, independent of the document), only if the app's resolver cannot meet the need: icons are not part of the document today, the view asks the resolver of its `assets` option; open question for the app: does its resolver read snapshot data; settle how registered sources count against the budget and whether they can be evicted
- Theming extras (nobody has asked yet):
    - a style key in the document, per connection and per node type, that a theme maps to tokens (groups already work this way); it also gives an icon tint per node type and per connection kind without one theme entry per node
    - reread the theme when a stylesheet finishes loading (cost check first; until then the app calls `refreshTheme`)
    - forced-colours and high-contrast handling; the font split into family, size and weight; publishing the effective tokens as CSS variables for HTML on nodes and the app's own panels; tinting a multi-colour SVG
    - one text measurer owned by each view and passed to painters like `assets` (a font load resets it in one place; replaces the per-document font counter)
    - watching the result of the theme with CSS transitions on hidden probes (notices stylesheet swaps and media queries without the attribute list; needs Firefox and Safari checks)
    - the stand-in of a tint change per draw site, not per reference
    - a review of the uneven CSS names (`--nodeeditor-selection-color`, `--nodeeditor-error-color` next to `--nodeeditor-text-color`) before 1.0
- Browsers: Safari (WebKit) verification the way Firefox runs in CI now (Playwright's WebKit and a job); real copy and paste in Firefox, because the tests that build synthetic clipboard events skip there
- Decorations: connection end markers (arrows) as a decoration of the path painter, at either end and per kind (kinds can share one router), never part of the connection policy
- Background patterns: dots and small, barely visible, semi-transparent crosses as switchable alternatives to the lines of the grid. At every zoom they follow the way the lines do now (thin and bold lines): when zoomed far out, the dense points or crosses fade out and every tenth one becomes the next level, and zoomed in, the finer level appears, so the pattern stays readable in both directions. Pattern, colour, spacing and the step between levels are theme values (CSS tokens as well)
- Animation and effects, honouring reduced motion: an animation hook for nodes and connections; moving dashes ("running ants") along a connection that is active, in the direction data moves; effects on nodes, such as a frame that shows how much data a node holds. Later it can sit on a separate, additional layer for data flow that the app feeds (which connections are active, which nodes are loaded), apart from the document and never stored in it; it needs the the port roles from Schematic editing to know the direction
- Minimap

### Drop target, app drawing and model

- Drop target extras (nobody has asked yet): take the ghost's size and title from the node type registry when the item names a registered type; an optional adapter that turns native HTML5 drag and drop, and dropped files, into the drop target's calls; a guide recipe for a palette built from the registry's creatable types
- Transient wires and markers drawn by the app that are not in the model (presence of other users, previews)
- Fine-grained subscriptions for React: read a slice of the model and re-render only when that slice changes
- A read-only list of history entries, and app labels for gesture history entries
- Leaving a group by touch (owner's idea, needs a decision)
- HTML node content for small graphs (needs a scope decision)
- More library fixes from the gallery (see [the gallery notes](changes/archive/2026-12-11-add-demo-gallery/notes.md)): history labels with names, a body rectangle for painters

### Quality and documentation

- Test gaps left from the spec audit: Escape while a submitted edit waits for the backend, a
    route made unroutable by pins, a backend refusing a group creation, menus at overview, a press
    on overlay padding giving focus, a hidden container, focus kept in an overlay field; a check
    that lists requirements no test names; spec wording that contradicts itself (routing
    obstacles, port states, targeted repaint, diagnostics fields); an interrupt matrix (every
    cancel source for every editing tool); a permission change in the middle of a gesture or a
    pending edit
- Replacing the document while a view is mounted: check what survives (HTML content on nodes, selection, viewport, open menus, a running gesture), test it and write it down
- Two views of one model with HTML content on the same node: each view has its own layer; test it and document it
- Contract statements missing from the specs (from the old baseline, one proposal): what the
    library does not do (workflow execution, value propagation, scheduling, units, nested
    graphs); typed contracts instead of property lookups; hiding a wire never deletes the
    connection; drawing and picking never change model data; how long read snapshots and
    subscribed values stay valid; a backend's changes are announced, never applied silently;
    undirected ports need an opt-in policy; equal labels never imply matching keys; arbitrary
    HTML content is not rasterized or moved to the GPU; Canvas2D as a validated decision
- One GitHub Pages site for the docs and the demo gallery (VitePress over `docs/`, TypeDoc API reference, the gallery under `/demos/`); the docs rework is done

### Speed and memory

- Mid-zoom frame drop with many nodes and many port circles visible together (seen by the owner's team). Already profiled in the archived change `improve-large-graph-performance` (task 7.1, zoom 0.4: wires 37%, node painters 24%, port glyphs 17%, culled query 17%; the biggest single cost is the `save` and `restore` around every node and wire painter, kept on purpose, so dropping them is a painter contract change). Next: act on that profile (batched port dots, painters that opt out of `save` and `restore`, a cheaper culled query) and repeat the profile; a README table of ms per frame and memory (heap, DOM nodes, mount time) for 1k, 5k and 20k nodes, close and fit-all, with and without HTML content, comes from a repeatable bench script
- Compact storage study: keep node, port and connection data in contiguous arrays addressed by index behind the stable IDs (as game engines store entities), to cut memory per node and garbage; measure the heap per node first, and keep the public model API unchanged
- Study the source of litegraph.js for ideas, even though it is much slower: interesting solutions, features worth having, ways it keeps drawing cheap; write the findings down as a list of candidate ideas for the backlog, nothing is copied

### Later

- Optional WebGL bulk layer for wires, port dots and overview shapes; Canvas2D keeps text and app painters (only if the mid-zoom item shows that the canvas calls are the limit)

## Housekeeping

- Repository settings: release environment reviewers, branch protection, private
  vulnerability reporting.
- Package setting on npm: disallow publishing with tokens, so only the release workflow can
  publish (0.4.0 already has provenance, so trusted publishing works).
- Rename `add-host-integration-checks` before it is built (the word "host" is not used for the backend).
