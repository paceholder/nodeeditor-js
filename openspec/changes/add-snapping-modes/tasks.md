# Tasks

## 1. The option and the resolver (view/interact)

- [x] 1.1 Add `snapMode: "off" | "grid"` (default `"grid"`) to `ToolOptions` and the defaults in `thresholds.ts`, keep `SnapMode` internal (D6), and create `src/view/interact/snapping/` with `snap-mode.ts` (`activeGridStep`) and `grid-snap.ts` (`roundToStep`) (D1, D2, D3); verify `snap-mode.test.ts` named for the snapping mode rule: `grid` with a positive step returns the step, `grid` with no or a non-positive step returns none, `off` returns none whatever the step; `thresholds.test.ts` shows the default is `grid` and `setToolOptions({ snapMode: "off" })` merges; `src/view/entry-points.test.ts`, `scripts/public-surface.test.ts` and `src/architecture.test.ts` pass
- [x] 1.2 Move `dragOffset` into `snapping/snap-move.ts` as `snapMove(input): { offset }` and keep `partitionMovable` in `move-offset.ts` (D3); verify the existing move tests pass unchanged, and `snap-move.test.ts` named for the rule for snapping the node's corner covers the corner landing on the grid, rotation and mirroring, others following the anchor, suppression and no grid, and `off` giving the raw offset

## 2. The tools use the mode (view/interact)

- [x] 2.1 Make the select-move tool call `snapMove` with the options and the suppress flag (D3, D5); verify `select-move-tool.test.ts` additions named for the snapping mode rule: with a grid step set the commit is snapped in `grid` mode and equals the raw offset in `off` mode
- [x] 2.2 Make the resize tool pass `activeGridStep(ctx.options)` into `resizeStep` and `resize-math.ts` use `roundToStep`; verify `resize-tool.test.ts` named for the snapping mode rule and the resize handle rule's grid scenario: snapped in `grid` mode, exact in `off` mode, exact with no step, and the existing resize tests pass unchanged
- [x] 2.3 Pass the resolved step to the drop target through `mount-view.ts` and use `roundToStep` in `place-ghost.ts`; verify `place-ghost.test.ts` and the drop target tests named for the snapping mode rule: the ghost's top-left snaps in `grid` mode and follows the pointer in `off` mode
- [x] 2.4 Verify the rule that the mode does not change nudging: a keymap or view test named for the snapping mode changes rule shows an arrow-key nudge moves by `gridStep` with the mode `off`
- [x] 2.5 Verify a runtime switch: a tool test named for the snapping mode changes rule changes the mode with `setToolOptions` during a drag, shows the next preview and the commit are exact and the gesture is not cancelled

## 3. Docs and gates

- [x] 3.1 Document `snapMode` and its relation to `gridStep` in `docs/reference/interaction.md` (tool options) and mention the planned alignment and port snapping only as "planned" in the backlog, not in the guide; add a line to `CHANGELOG.md` if the project keeps unreleased entries
- [x] 3.2 Update `openspec/backlog.md` (this change and its two follow-ups); run `openspec validate --specs --strict`, `npm run lint`, `npm run typecheck`, `npm test` and `npm run test:browser`; verify each exits with 0
