# Design

## Context

- Snapping is spread over three call sites that each read the raw `gridStep`: `dragOffset` in
  `move-offset.ts` (called from `select-move-tool.ts`), `resizeStep` in `resize-math.ts`
  (called from `resize-tool.ts`) and `placeGhost` in `drop-target/place-ghost.ts` (its step comes
  from `mount-view.ts`). Keyboard nudging reads `gridStep ?? 1` in `view-editing.ts` as a step
  size, not as snapping.
- `ToolOptions` is a flat, frozen record with defaults in `thresholds.ts`; `resolveToolOptions`
  merges the top level and the nested option objects; `setToolOptions` patches at runtime.
- The suppression modifier is Alt, read from the pointer input at each call site.
- Motivation, scope and what follows are in the proposal.

## Goals / Non-Goals

**Goals:** one place that says which snapping applies; no change for an app that sets nothing;
a seam where later modes plug in without editing the three tools again.

**Non-Goals:** any new snapping behaviour, a plugin registry for modes (a closed union and a
switch are enough until a third mode exists), changing nudging, changing the suppression
modifier.

## Decisions

### D1. A flat option `snapMode`, not an object
`ToolOptions.snapMode: "off" | "grid"`, default `"grid"`. A flat string matches
`emptyDrag`, `marquee` and `wheel`, and needs no change in `resolveToolOptions`. The
later alignment mode adds a value to the union; the opt-in port snapping adds its own option
(an object or `false`, like `autoPan` and `reconnect`) because it has settings and is not
exclusive with alignment.
Rejected: a nested `snapping: { mode, gridStep }` (it would move `gridStep`, which nudging and the
docs already use; pre-release breakage with no gain); `gridStep: undefined` as the only
"off" (cannot turn snapping off while keeping the nudge step).

### D2. The default is `grid`, which snaps only with a step
`grid` with no `gridStep` snaps nothing, so today's default app is unchanged and an app that sets
`gridStep` keeps working. `off` is the new way to keep the step for nudging and not snap.

### D3. One resolver and one rounding helper
A new folder `src/view/interact/snapping/` (layer interact, so view/render and below are reachable
and the tools above may import it):
- `snap-mode.ts`: the `SnapMode` type and `activeGridStep(options): number | undefined`, which
  returns `gridStep` when the mode is `grid` and the step is positive, else `undefined`.
- `grid-snap.ts`: `roundToStep(value, step)`, the one rounding used by move, resize and the ghost.
- `snap-move.ts`: `snapMove(input): { offset: Vec2 }`, the pure function behind the move. Today
  it calls the grid case; it takes the whole drag input (start, current, anchor, options, the
  suppress flag) so an alignment case can be added beside it with the scene's ports and return
  guides in the same result object. The result is an object now so adding `guides` later changes
  no call site's shape.

`dragOffset` in `move-offset.ts` moves into `snap-move.ts` (the file keeps the partition code).
`resizeStep` takes the already-resolved step (`activeGridStep(options)`), so `resize-math.ts`
stays free of the option type. `placeGhost` is unchanged; `mount-view.ts` passes the resolved
step into the drop target's `gridStep` dependency.

### D4. Mode is read at each input event
The tools read `ctx.options` on every event (options are re-resolved from the patch), so a runtime
change applies on the next event and a gesture is never cancelled. No new state in any tool.

### D5. The suppression modifier is untouched
Alt still suppresses grid snapping in move and resize. Its meaning is revisited with
`add-host-integration-checks` and the docking work; this change only keeps the flag flowing
through the new function so that decision stays local.

### D6. Docs and entry points
`SnapMode` is not exported: the `view` entry is at its settled ceiling of exported names, and
apps can write `ToolOptions["snapMode"]`. The functions of the snapping folder are internal; no
new export in `view` or `view/advanced`.

## Risks / Trade-offs

- A closed union and a switch will need a second look when the third mode lands → acceptable; the
  seam is one function, and a registry before a second case exists would be speculation.
- `snapMove`'s input shape is a guess about what alignment needs (scene ports, zoom) → keep the
  input a plain object, so the alignment change extends it without touching the callers.
- Apps that set `gridStep` and expected `undefined` to mean off still get that: the default mode
  with no step snaps nothing.

## Migration Plan

Additive. No app has to change anything. Rollback is a revert; no data or snapshot format is
touched.
