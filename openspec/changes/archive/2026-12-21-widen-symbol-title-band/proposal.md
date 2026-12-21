# Proposal

## Why

The band an image symbol reserves for its title is only as wide as the picture. A title wider
than its picture sticks out of the band sideways: past its group's frame, and past the node's
painted bounds, so the part of a title that reaches onto the screen disappears when its node is
just outside it.

## What Changes

- **A label width in the geometry contract.** A node geometry may give its label band a width
  (`labelWidth`) next to its height (`labelBelow`). The band is centred under the body and never
  narrower than it; painted bounds and group frames include it.
- **The image-symbol preset sizes the band from the title**: a width the app measures
  (`labelWidth(node)`), or an estimate from the title's length at `labelFontSize`. A rename
  resizes the band and the group's frame.
- The icons and symbols demo groups its valves, whose titles are wider than their pictures.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `geometry`: the node geometry contract allows a label band wider than the body, and a new
  requirement gives the image-symbol preset a band as wide as its title.

## Impact

- `node-geometry.ts`, the image-symbol geometry preset and `scene-entries.ts` in core.
- Two optional options of `createImageSymbolGeometry` (`labelWidth`, `labelFontSize`) and one
  optional member of `NodeGeometry` (`labelWidth`). No new exported names. Not breaking.
- The view guide, the geometry reference, the demo and the changelog.
