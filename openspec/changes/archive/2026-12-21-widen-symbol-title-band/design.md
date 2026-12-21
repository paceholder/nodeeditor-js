# Design

## Context

Group frames and painted bounds are computed in core, which has no fonts. The view's model
binding keeps theme changes away from the geometry, so a theme change never rebuilds the scene.

## Decisions

### D1. An estimate in the geometry, a measured width from the app
Core cannot measure text, and measuring in the view would let the theme and font loading reach
the geometry: a theme change would rebuild every symbol and frame, and a scene two views share
would use one view's fonts. So the preset estimates the width: 0.6 of `labelFontSize` (13 by
default, the theme's) per character plus the painter's 4-unit halo, above the about 0.55 of
common sans-serif fonts. An app that measures titles passes `labelWidth(node)`.

### D2. A rename goes through `dependsOn`
The preset declares `dependsOn: ["title"]` when it has a band, so a rename rebuilds the node and
its group's frame through the existing update path; no new update logic.

## Risks / Trade-offs

- A title in a much larger font, or full of wide letters, can still stick out a little; the app
  sets `labelFontSize` or passes a measured width.
- A rename of a symbol now rebuilds its geometry and its group's frame.
