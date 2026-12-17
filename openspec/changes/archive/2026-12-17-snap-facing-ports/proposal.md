## Why

Port snapping matched positions only, so two ports facing the same way, such as two right-hand
ports, could be put on each other. No wire can leave such a pair sensibly, and the nodes end up
on top of one another.

## What Changes

- `portSnapping.directions`, a set of `opposite`, `perpendicular` and `co-directional`, says
  which pairs may snap. The default is the first two, so ports facing the same way no longer
  snap. A port with no single direction snaps with any.
- Alignment is unchanged: top and bottom ports level with each other, and so do side ports,
  whichever way they face.

## Capabilities

### Modified Capabilities
- `interaction`: which ports are port snapping targets.

## Impact

- The port finder in `view`. One new field of the port snapping options; no new exported names.
