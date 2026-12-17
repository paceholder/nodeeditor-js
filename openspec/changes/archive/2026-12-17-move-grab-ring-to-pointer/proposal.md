## Why

The cue of a wire that can be pulled off drew two marks: a dot under the pointer and a ring
fixed where the grab zone stops. The ring sat away from the pointer, so it did not show where
the wire is taken.

## What Changes

- One solid point drawn like a port, on the wire nearest the pointer. The ring is gone.
- The wire is faded from the point to the edge of the port, not over the whole zone, and no
  unfaded stub is left beside the port.
- The cue and the press start 12 CSS pixels from the wire instead of the picking tolerance.
- The hover cursor no longer turns into a hand, over a wire or over a full port.

## Capabilities

### Modified Capabilities
- `interaction`: what the grab cue draws and from how far.

## Impact

- The cue painter and the grab zone in `view`. No public names or options change.
