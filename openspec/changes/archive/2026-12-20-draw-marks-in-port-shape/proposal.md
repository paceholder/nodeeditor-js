# Proposal

## Why

A port type can have its own shape, size and colour, such as a small square for a mechanical port.
Some marks the view draws at a port ignored that: the ring where ports snap together was a circle
of the theme's port size, and so were the gap in the fade of a wire about to be pulled off and the
point at its loose end. Around a larger square port they sat inside it or cut its corners. When
zoomed in, the ring also ended up inside an ordinary round port.

## What Changes

- The outline where ports snap together has the shape of the larger of the two ports, and stays the
  same few pixels outside both at every zoom.
- The fade of a wire stops at the edge of the port's own shape, and the point at a loose end looks
  like the port the end was pulled off, or the port a new wire starts from.
- Round ports of the theme's size, the default, look as before, except that the snap outline
  now follows the zoom as they do.
- A gallery demo shows round and square ports by theme values and two glyphs of the app's own, and the
  view guide says how to choose between the two.

## Capabilities

### Modified Capabilities

- `interaction`: the snap outline, the grab point and the loose end follow the port's own style.

## Out of Scope

- A way for an app's own glyph to tell the view its outline. Marks around such a glyph follow the
  shape and size set for its port type. It is an idea in the backlog.

## Impact

The preview painters, the reconnect and move tools' preview data (each entry of `snaps` names its
two ports), the view guide, a new demo and the changelog. No new exported name.
