# Backlog

Ranked list of open changes and queued ideas. Each change name links to its proposal
under `openspec/changes/`; an idea gets a proposal before work starts. Update this list whenever a
change is proposed, reprioritized, finished or archived.

## Open changes

| Change | Open tasks | Next step |
| ------ | ---------- | --------- |
| [`port-signature`](changes/port-signature/proposal.md) | 1 of 19 | Built, on one branch with `add-dataflow-entry`: a free signature on ports instead of a direction, neutral connection ends, an app rule for which ports may meet, orientation in degrees, snapping by angle, file format 2. Open: the archive |
| [`add-dataflow-entry`](changes/add-dataflow-entry/proposal.md) | 1 of 13 | Built on `port-signature`: the optional entry `@paceholder/nodeeditor-js/dataflow` (input and output ports, the output-to-input rule, the card sides, readers); the demos use it and the concept pages are in `docs/concepts/`. Next: review, then archive after `port-signature`, in the same release |
| [`consolidate-decorations`](changes/consolidate-decorations/proposal.md) | 10 of 10 | Needs a discussion before any code: what a decoration is (an app's look) versus interaction feedback (selection, padlock), nodes and wires side by side, positions on a wire, and which end gets an arrow now that the ends have no order; a first design sits on shelved branches |
| [`rework-minimap-as-overview`](changes/rework-minimap-as-overview/proposal.md) | 12 of 12 | Planned, not started: the minimap shows the whole document with a frame for the main view instead of the main view's area; dragging the frame pans the main view, a press outside it centres the view. A consumer asked for this kind. Next: review the design, then build |
| [`add-hold-to-connect`](changes/add-hold-to-connect/proposal.md) | 14 of 14 | Next: draw no wire where connected ports meet, then hold a snapped pair for about 500 ms and release to connect it (all compatible pairs), in one history entry; the wire of coincident ends is not drawn; replaces the old docking change. The first app that uses the editor declined it for now |
| [`add-host-integration-checks`](changes/add-host-integration-checks/proposal.md) | 25 of 25 | Ready to start; rename it first |
| [`cache-picking-polylines`](changes/cache-picking-polylines/proposal.md) | 9 of 9 | Owner decides the thresholds |
| [`fix-safari-clipboard`](changes/fix-safari-clipboard/proposal.md) | 16 of 16 | Owner decides the scope; needs a real Safari (see the Safari item under Drawing and theming) |
| [`add-keyboard-navigation`](changes/add-keyboard-navigation/proposal.md) | 15 of 15 | Owner approval (widens the accessibility decision, which is postponed) |

## Ideas

Ranked in groups; within a group roughly in order, as plain bullets so a move never renumbers the rest. Each needs a proposal first.

### Next: fixes and checks

- Very long chains: a 20,000-node chain must not overflow the stack in diffing, route invalidation, change events, group nesting or undo; add tests with that size
- Icon cache memory outside the budget (tinted variants make it larger)
- Split the files over the size rule
- Touch and pen safety: during a drag, a pointer that is not the second touch of a pinch is ignored (check what happens today)
- Trackpad check on a physical device: pinch, Control-wheel and two-finger pan, so far tested only with synthetic events

### Schematic editing

- Collapse and expand a group: the members hide, the frame becomes one node-like box, and connections from outside move to its edge
- A cut tool for trimming connections: drag a line across one or several connections, the cut parts show in red with a cut mark, and on release the cut connections are removed in one history entry
- Add a node where a connection is released on empty space (needs discussion): the app's chooser offers the creatable node types and the new node is connected in one history entry (today an empty drop keeps or deletes the connection); the flow: pull a wire from a port and release it in empty canvas, the app opens its context menu there to pick the next node, which is created at that point and joined to the loose end. The library part is a release outcome event (port, world and screen position) the app answers, and a policy query "first compatible port of this node type for this loose end" so the app never picks the port; Escape or a press elsewhere cancels with nothing committed. It reuses the context menu hook and the connection choice flow (check what the release event carries today)
- Insert a node into a wire by dropping it on the wire: one command and one patch (remove the connection, add two, policy checked), a highlight on the wire as the preview; palette drops work the same way (junctions split wires today, nodes do not)
- Click then click as a second way to connect, and a per-port choice of gesture
- Collapsed connections: two ports of chained components that touch directly are joined without a drawn wire, so a chain of physical components reads as one run (needs the ports with a role first). `add-hold-to-connect` covers the undrawn wire without the roles
- Snap step that follows the drawn grid (tried in a demo and rejected: only about two grid levels fit on screen, and nodes are too small to place on a coarse level). Instead the default `gridStep` could be the theme's `gridSpacing`, so the drawn grid and the snap step are one number
- Magnetic target: while connecting, the nearest compatible port within a radius that grows at low zoom is the target (check the current target search first, and share the candidate finder with `add-hold-to-connect`)
- Connection routes: easier editing of orthogonal wires (needs discussion), waypoints, wire jumps at crossings, obstacle avoidance; waypoint details: the insertion index is the nearest segment, waypoints in a mixed selection move in the same patch, add and remove are deliberate gestures (a plain click on a wire stays a selection)
- Several wires between the same two ports drawn with parallel offsets (not built; check what happens today)
- Replace a node, keeping compatible connections
- Ordered constraint chains: one place where grid snap, alignment, group rules and app rules adjust a proposed move, and one place where zoom range, pan bounds and app rules adjust a proposed viewport, with the source of the request (wheel, pinch, keyboard, program) visible; includes pan bounds as a rectangle or a function of the content bounds, re-applied after zoom and resize, and snapping on release (builds on the snapping modes)
- Graph query helpers in core: upstream and downstream closure, roots, leaves, induced subgraph; iterative so a 20,000-node chain is safe (neighbours already exist)
- Inline notes attached to a node

### Drawing and theming

- A size cue while a connection is dragged, driven by the distance (as in the C++ predecessor): compatible ports near the loose end grow, incompatible ones shrink; a second cue beside the target states, with no animation
- Export the view or a selection as a PNG or an SVG image, for documentation and reports
- Connection labels (needs discussion): text along a connection, drawn by the path painter and kept out of the model's graph data, with an optional HTML label for app content
- Theming extras (nobody has asked yet):
    - a style key in the document, per connection and per node type, that a theme maps to tokens (groups already work this way); it also gives an icon tint per node type and per connection kind without one theme entry per node
    - reread the theme when a stylesheet finishes loading (cost check first; until then the app calls `refreshTheme`)
    - forced-colours and high-contrast handling; the font split into family, size and weight; publishing the effective tokens as CSS variables for HTML on nodes and the app's own panels; tinting a multi-colour SVG
    - one text measurer owned by each view and passed to painters like `assets` (a font load resets it in one place; replaces the per-document font counter)
    - watching the result of the theme with CSS transitions on hidden probes (notices stylesheet swaps and media queries without the attribute list; needs Firefox and Safari checks)
    - the stand-in of a tint change per draw site, not per reference
    - a review of the uneven CSS names (`--nodeeditor-selection-color`, `--nodeeditor-error-color` next to `--nodeeditor-text-color`) before 1.0
- Browsers: Safari (WebKit) verification the way Firefox runs in CI now (Playwright's WebKit and a job); real copy and paste in Firefox, because the tests that build synthetic clipboard events skip there
- Decorations: connection end markers (arrows) as a decoration of the path painter, at either end and per kind (kinds can share one router), never part of the connection policy; marker placement by arc length and tangent, with the marker shape as data per kind (to be settled in `consolidate-decorations`)
- A graph walk for dataflow apps, if an app asks: a breadth-first traversal from an output through the inputs it feeds, in the dataflow entry, built on `outputOf`, `inputOf` and `connectionsOfPort`. Open questions: how cycles end, how an app re-runs only the part that changed, and whether the order should be breadth-first or by dependency. The library still never computes or stores values
- Animation and effects, honouring reduced motion: an animation hook for nodes and connections; moving dashes ("running ants") along a connection that is active, in the direction data moves; effects on nodes, such as a frame that shows how much data a node holds. Later it can sit on a separate, additional layer for data flow that the app feeds (which connections are active, which nodes are loaded), apart from the document and never stored in it; it needs the the port roles from Schematic editing to know the direction
- A lower repaint rate for the minimap on very large graphs (at 50,000 nodes its paint costs about as much as the scene layer on every pan frame)
- Free-form (lasso) selection as an alternative to the marquee; not a priority
- Zoom details: wheel delta normalised by delta mode with a per-event clamp (check `pointer-input`), a source tag on viewport changes, an optional eased zoom, "fit these IDs" capped at 100%
- Public test handles for canvas views: the screen position of a node, port or wire midpoint and "what is at this point", for the end-to-end tests of apps (on `view/advanced`, documented)

### Drop target, app drawing and model

- Drop target extras (nobody has asked yet): take the ghost's size and title from the node type registry when the item names a registered type; an optional adapter that turns native HTML5 drag and drop, and dropped files, into the drop target's calls; a guide recipe for a palette built from the registry's creatable types; click to add at the viewport centre; thumbnails painted by the real node painters
- Transient wires and markers drawn by the app that are not in the model (presence of other users, previews)
- Fine-grained subscriptions for React: read a slice of the model and re-render only when that slice changes
- A read-only list of history entries, and app labels for gesture history entries; an explicit way to make several commands one entry (owner decision needed on app entries that are not patches, which conflict with "undo applies the inverse patch")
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
- Small checks against the code: a bezier handle length that uses the larger of half the cross distance and the along distance, and a loop shape for a wire from a node to itself; dimming the groups that cannot take the dragged node; a display path for warnings the app computes; for undirected round nodes, a port that is the whole node outline (nearest point) and a button at the middle of a wire
- Contract statements missing from the specs (from the old baseline, one proposal): what the
    library does not do (workflow execution, value propagation, scheduling, units, nested
    graphs); typed contracts instead of property lookups; hiding a wire never deletes the
    connection; drawing and picking never change model data; how long read snapshots and
    subscribed values stay valid; a backend's changes are announced, never applied silently;
    input and output ports need an opt-in layer; equal labels never imply matching keys; arbitrary
    HTML content is not rasterized or moved to the GPU; Canvas2D as a validated decision
- One GitHub Pages site for the docs and the demo gallery (VitePress over `docs/`, TypeDoc API reference, the gallery under `/demos/`), with the four kinds of documentation kept apart: examples and a getting-started tutorial (learning), how-to guides (one task each, such as saving, validating on a server, a palette, auto layout, a node toolbar), reference (tokens, events, commands, options, formats, API) and explanation (architecture, decisions, glossary). First regroup the navigation over the existing pages, then split the long guides (the view guide is 1,600 lines) by kind, then write what is missing; the docs rework is done; also an `llms.txt` for the site and a type-coverage check in CI
- Recipes in the guides, built on the public API and not shipped as features: an automatic layout (layered and tree layouts through a layout library the app chooses, fed from the synced model and applied as one history entry), and a toolbar next to the selected node or connection built on the overlay; and a searchable add-node context menu built from the registry's creatable types. Open question for the automatic layout: a core-built layout input (node sizes, real port anchors and sides, group nesting, pinned nodes) with an optional animated apply that any gesture cancels would make the recipe far better than positions from sizes alone, so decide whether that input builder ships as a feature

### Speed and memory

- Side-by-side performance comparison with another widely used DOM-based node editor on equivalent fixtures and visual detail (a converter from the benchmark fixtures; the fixtures hold only positions, sizes, ports and endpoints), reporting workload-dependent gains and losses rather than one global speed claim; no harness exists yet
- Mid-zoom frame drop with many nodes and many port circles visible together (seen by the owner's team). Already profiled in the archived change `improve-large-graph-performance` (task 7.1, zoom 0.4: wires 37%, node painters 24%, port glyphs 17%, culled query 17%; the biggest single cost is the `save` and `restore` around every node and wire painter, kept on purpose, so dropping them is a painter contract change). Next: act on that profile (batched port dots, painters that opt out of `save` and `restore`, a cheaper culled query) and repeat the profile; the README tables of ms per frame and memory for 1k, 10k and 20k nodes come from the scale sweep in the browser benchmarks, so repeat it after the work to see the gain
- Compact storage study: keep node, port and connection data in contiguous arrays addressed by index behind the stable IDs (as game engines store entities), to cut memory per node and garbage; measure the heap per node first, and keep the public model API unchanged
- Study the source of litegraph.js for ideas, even though it is much slower: interesting solutions, features worth having, ways it keeps drawing cheap; write the findings down as a list of candidate ideas for the backlog, nothing is copied

### Later

- Optional WebGL bulk layer for wires, port dots and overview shapes; Canvas2D keeps text and app painters (only if the mid-zoom item shows that the canvas calls are the limit)

## Housekeeping

- Package setting on npm: disallow publishing with tokens, so only the release workflow can
  publish (0.4.0 already has provenance, so trusted publishing works).
- Rename `add-host-integration-checks` before it is built (the word "host" is not used for the backend).
