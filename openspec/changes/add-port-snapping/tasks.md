# Tasks

## 1. Check the routers first

- [x] 1.1 Read the Bezier, straight and orthogonal routers with two levelled ports whose normals do not face each other (right against right, top against left, both facing the same way) and with two coinciding ports, and write what each draws into `design.md` D9; verify with a headless scene test named for the port levelling rule and the port snapping rule that lists the route of each pair and shows no router throws or returns a non-finite path; then decide, with the owner if the result is ugly, whether the finder filters by facing

## 2. The finder (view/interact/snapping)

- [x] 2.1 Implement `port-candidates.ts` for `level` (D1, D2, D3): axis from the normal, tolerance and reach in world units, nearest wins with ties by port ID, hysteresis against the previous choice; verify `port-candidates.test.ts` named for the port levelling rule and the level candidate choice rule: horizontal normals level y only, vertical level x only, a zero normal levels both, the 45-degree tie levels both, outside the tolerance nothing levels, the nearest of two wins and an equal pair goes to the lower port ID, 200 seeded jitter frames around the tolerance never alternate, the result is identical for shuffled input order
- [x] 2.2 Add the `coincide` mode of the finder (D1, D6); verify named for the port snapping targets rule and the several coinciding pairs rule: the radius is in CSS pixels at zoom 0.5 and 2, every port is a target whatever the policy would say, the nearest pair wins and ties go to the lower port ID, the moved nodes' own ports are never targets, hysteresis holds under jitter, and a second pair within half a CSS pixel after the shift is listed
- [x] 2.3 Wire the scene: a `targets` function from `scene.queryRect` and `anchors` (D4); verify `port-targets.test.ts` named for the alignment reach and targets rule: a port beyond the reach is not found, a port inside is, and the number of nodes read equals the nodes inside the rectangle in graphs of 1,000 and 20,000 nodes

## 3. Options, mode and the pipeline

- [ ] 3.1 Add `alignment` to `SnapMode`, `alignmentReach` (default 1) and `portSnapping: PortSnappingOptions | false` (default `false`; `{ radiusPx: 12 }`, nested defaults filled) to `ToolOptions`; make `activeGridStep` return nothing for `alignment`; verify `snap-mode.test.ts` and `thresholds.test.ts` named for the alignment mode rule and the port snapping rule: the default stays `grid`, `alignment` never gives a grid step, `portSnapping` is `false` by default, a partial object keeps the other defaults, and any combination of mode and option is accepted
- [x] 3.2 Extend `snapMove` to the pipeline of D5 and return `{ offset, guides, snaps }`; verify `snap-move.test.ts` named for the snapping priority rule: port snapping beats alignment beats the grid, leaving the port zone returns to the mode, port snapping works in `off` mode, alignment works with port snapping off, suppression gives the raw offset in all, below `lodHidePortsBelow` nothing aligns or snaps, and the existing grid and `off` results are unchanged
- [x] 3.3 Use it in the select-move tool: keep the previous choices in the drag state, give the moved ports of every movable node, apply one offset to the group (D8); verify `select-move-tool.test.ts` additions named for the alignment in group moves rule and the port snapping rule: a group moves by one levelled or snapped offset, a locked node does not move and does not take part, Escape and lost capture commit nothing and clear the marks, 200 moves give one command, resize, nudge and the drop ghost do not align or snap

## 4. Marks

- [x] 4.1 Add the theme token `alignmentGuideColor` with the CSS name `--nodeeditor-alignment-guide-color`, its default in the dark and light themes and the presets (D7); verify the token-registry and CSS theme tests named for the alignment guides rule: the default exists in every theme, a page value is read after a refresh, a bad value falls back like the other colour tokens; `scripts/public-surface.test.ts` still passes (the owner decides what to export)
- [x] 4.2 Add `guides` and `snaps` to the move preview and draw them in `render/paint/previews/snap-marks.ts` after the ghosts; verify a painter test named for the alignment guides rule and the several coinciding pairs rule: one horizontal line through two aligned ports, at most one per axis, a ring at each coinciding pair, nothing when both are empty, and a browser test `src/view/port-snapping.browser.test.ts` in Chrome that levels two ports and sees the guide pixel in the token colour, snaps ports together and sees the ring, releases, and finds the marks gone, one undo entry and no connection, and an exported image without the marks

## 5. Benchmark, docs and gates

- [x] 5.1 Add the stress-page case and the headless bench entry (D10); verify the nodes examined are equal for 1,000 and 20,000 nodes and record the frame times in `bench/README.md`
- [x] 5.2 Document the mode, the two options, the priority, the token and the router finding in `docs/reference/interaction.md` and the theming guide, add the `CHANGELOG.md` entry, extend the snapping demo, update `openspec/backlog.md`, run `openspec validate --specs --strict`, lint, typecheck, `npm test` and both browser suites; verify each exits with 0
