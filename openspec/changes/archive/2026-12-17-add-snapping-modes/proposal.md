# Proposal

## Why

Snapping today is one thing: a grid step. Moving, resizing and placing a dropped item each round
to it through their own copy of the same arithmetic, and an app cannot say "do not snap" without
clearing the grid step that keyboard nudging also uses. Engineering diagrams (a 1D system
schematic, say) need other kinds of snapping: lining a port up with another node's port, and
later joining two ports. Those must be alternatives to the grid, not extra switches on top of
it, and they should share one place in the code. This change makes snapping a choice of mode and
puts today's grid behind it, so the next changes add modes without touching the tools again.

## What Changes

- **A snapping mode option.** `ToolOptions.snapMode` is `"off" | "grid"`. The default is `"grid"`,
  which snaps only when `gridStep` is set, exactly as today, so no existing app changes. `"off"`
  stops every pointer snap while keeping `gridStep` as the keyboard nudge step. Only one mode is
  active at a time; later modes (`"alignment"`) join the same union and exclude the grid.
- **One place for the decision.** Node move, resize and the drop target's ghost placement each
  read `gridStep` and round with their own `Math.round(v / step) * step`. They will ask one
  function in a new snapping module under `view/interact` which grid step applies (none when the
  mode is not `grid`) and share one rounding helper. The move's snap becomes a pure function that
  returns its offset in a result object, which later modes extend with guide data.
- **Runtime switch.** `setToolOptions({ snapMode })` takes effect from the next input event, like
  every other tool option.
- **No behaviour change by default.** Same corner snapping, same Alt suppression, same results.
  This is a refactor with a new option.

Planned next, as separate changes (listed in the backlog, not part of this one):

- **Port alignment and port snapping** (`add-port-snapping`): two independent options that move a
  node by position only. The mode `"alignment"` levels a moved port with other nodes' ports (horizontal
  ports snap y, vertical ports snap x) with guide lines; the option `portSnapping` makes two ports
  coincide. Port snapping wins over alignment, which wins over the grid, and none requires another.
- **Hold to connect** (`add-hold-to-connect`): after a snapped pair is held for about 500 ms
  (configurable) and confirmed, a release connects it in one history entry, and the wire of coincident
  ends is not drawn. It replaces the old docking change.

Requirements implemented: the snapping mode rule and the snapping mode changes rule (new).
Refined: the rule for snapping the node's corner.
Relies on, unchanged: the rule for group movement with snapping, the grid snapping scenario of the resize handle rule and the one committed edit per gesture rule; their wording about "grid snapping" holds in the default mode.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `interaction`: a snapping mode option with `off` and `grid`; the corner snapping, group movement and resize snapping rules are stated in terms of the mode.

## Out of Scope

- Alignment, port snapping, guide drawing and the dwell (follow-up changes; see the backlog).
- Changing which modifier suppresses snapping. Alt keeps suppressing the grid here; its fate is
  decided with `add-host-integration-checks` and the docking work.
- Keyboard nudging: its step is `gridStep` and does not depend on the mode.
- The drop target's ghost taking part in port-based snapping. A dragged-in item is not a node
  and has no ports; it only follows the grid mode.

## Impact

- `src/view/interact/tools/move-offset.ts`, `select-move-tool.ts`, `resize-math.ts`,
  `resize-tool.ts`, `thresholds.ts` (the option and its defaults), `drop-target/place-ghost.ts`,
  `mount-view.ts` (the drop target's step), a new `src/view/interact/snapping/` folder.
- `ToolOptions` and `ToolOptionsInput` in the `view` entry point gain one field. The change is
  additive.
- Docs: `docs/guides/view.md` (tool options) and the backlog.
