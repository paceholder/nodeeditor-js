# Backlog

Ranked list of open changes and queued ideas. Each change name links to its proposal
under `openspec/changes/`; an idea gets a proposal before work starts. Update this list whenever a
change is proposed, reprioritized, finished or archived.

## Open changes

| # | Change | Open tasks | Next step |
| - | ------ | ---------- | --------- |
| 1 | [`add-docking`](changes/add-docking/proposal.md) | 10 of 10 | Ready to start |
| 2 | [`fix-safari-clipboard`](changes/fix-safari-clipboard/proposal.md) | 16 of 16 | Owner decides the scope; needs a real Safari |
| 3 | [`add-host-integration-checks`](changes/add-host-integration-checks/proposal.md) | 25 of 25 | Ready to start |
| 4 | [`cache-picking-polylines`](changes/cache-picking-polylines/proposal.md) | 9 of 9 | Owner decides the thresholds |
| 5 | [`close-archive-gaps`](changes/close-archive-gaps/proposal.md) | 19 of 19 | Needs a reference machine and memory ceiling |
| 6 | [`add-keyboard-navigation`](changes/add-keyboard-navigation/proposal.md) | 15 of 15 | Owner approval (widens the accessibility decision) |

## Ideas

Roughly in order; each needs a proposal first.

1. More library fixes from the gallery (see [the gallery notes](changes/archive/2026-12-11-add-demo-gallery/notes.md)):
   history labels with names, a body rectangle for painters
2. Research: three styling tiers (global, node type, single node); the document may carry a
   style key per node or connection that the theme maps to colors, so no fonts or pens are saved
3. Port-aligned snapping
4. Optional WebGL bulk layer for wires, port dots and overview shapes; Canvas2D keeps text and
   app painters (mid-zoom frame drop; no Canvas2D port batching meanwhile)
5. Easier editing of orthogonal wires (needs discussion)
6. Connection kind from the port's `typeKey` (needs discussion)
7. A read-only list of history entries, and app labels for gesture history entries
9. Leaving a group by touch (owner's idea, needs a decision)
10. HTML node content for small graphs (needs a scope decision)
11. Icon cache memory outside the budget
12. Split the files over the size rule
13. Waypoints on connections
14. Wire jumps at crossings
15. Obstacle avoidance in routing
16. Replace node, keeping compatible connections
17. Alignment guides while moving
18. Animation hook, including animated flow along wires (honouring reduced motion)
19. Minimap
20. Safari (WebKit) verification, the same way as Firefox now runs in CI (an install of Playwright's WebKit and a job); and real copy and paste in Firefox, because the tests that build synthetic clipboard events skip there
21. Test gaps left from the spec audit: Escape while a submitted edit waits for the backend, a
    route made unroutable by pins, a backend refusing a group creation, menus at overview, a press
    on overlay padding giving focus, a hidden container, focus kept in an overlay field; a
    painter that always throws is retried every frame and its node gets no error state (a
    bug); a check that lists requirements no test names; spec wording that contradicts itself
    (routing obstacles, port states, targeted repaint, diagnostics fields); an interrupt matrix (every cancel source for every
    editing tool); a permission change in the middle of a gesture or a pending edit
22. One GitHub Pages site for the docs and the demo gallery (VitePress over `docs/`, TypeDoc API reference, the gallery under `/demos/`); the docs rework is done
23. Replacing the document while a view is mounted: check what survives (HTML content on
    nodes, selection, viewport, open menus, a running gesture), test it and write it down
24. Very long chains: a 20,000-node chain must not overflow the stack in diffing, route
    invalidation, change events, group nesting or undo; add tests with that size
25. Two views of one model with HTML content on the same node: each view has its own layer;
    test it and document it
26. Connection end markers (arrows) as a decoration of the path painter, at either end and
    per connection kind (kinds can share one router), never part of the connection policy
27. Contract statements missing from the specs (from the old baseline, one proposal): what the
    library does not do (workflow execution, value propagation, scheduling, units, nested
    graphs); typed contracts instead of property lookups; hiding a wire never deletes the
    connection; drawing and picking never change model data; how long read snapshots and
    subscribed values stay valid; a backend's changes are announced, never applied silently;
    undirected ports need an opt-in policy; equal labels never imply matching keys; arbitrary
    HTML content is not rasterized or moved to the GPU; Canvas2D as a validated decision
28. Fine-grained subscriptions for React: read a slice of the model and re-render only when
    that slice changes
29. Transient wires and markers drawn by the app that are not in the model (presence of other
    users, previews)
30. Several wires between the same two ports drawn with parallel offsets (not built; check what
    happens today)
31. Collapsed connections: two ports of chained components that touch directly are joined without a drawn wire, so a chain of physical components reads as one run (needs the schematic port work first)
32. Drop target extras (nobody has asked yet): take the ghost's size and title from the node type registry when the item names a registered type; an optional adapter that turns native HTML5 drag and drop, and dropped files, into the drop target's calls; a guide recipe for a palette built from the registry's creatable types
33. Theming extras (nobody has asked yet): forced-colours and high-contrast handling; per-type and per-entity values from CSS, or better a style key in the document that a theme maps to tokens (groups already work this way); the font split into family, size and weight; publishing the effective tokens as CSS variables for HTML on nodes and the app's own panels; Firefox and Safari checks of the CSS layer; tinting a multi-colour SVG
34. Theming, next steps: one text measurer owned by each view and passed to painters like `assets` (so a font load resets it in one place; replaces the per-document font counter); watching the result of the theme with CSS transitions on hidden probes, which would notice stylesheet swaps and media queries without the attribute list (needs Firefox and Safari checks); the stand-in of a tint change per draw site, not per reference; a review of the uneven CSS names (`--nodeeditor-selection-color`, `--nodeeditor-error-color` next to `--nodeeditor-text-color`) before 1.0

## Housekeeping

- Repository settings: release environment reviewers, branch protection, private
  vulnerability reporting.
- Package setting on npm: disallow publishing with tokens, so only the release workflow can
  publish (0.4.0 already has provenance, so trusted publishing works).
- Side branches to rebuild or drop: `research-*`, `host-plain-language`.
