## ADDED Requirements

### Requirement: Tinted monochrome icons
The asset service SHALL accept an optional tint colour with an asset reference and cache the drawn image by reference, tint and zoom bucket. In an SVG asset `currentColor` SHALL take the tint; without a tint the asset is drawn as it is, a raster asset ignores the tint, and a tint that is not a plain CSS colour is ignored. The resolver SHALL be called once per reference, and invalidating a reference SHALL drop all its tints.

#### Scenario: Two themes, one resolver call
- **WHEN** an SVG icon drawn with `currentColor` is drawn with a light tint and then with a dark tint
- **THEN** the two images have the two colours and the resolver was called once

#### Scenario: Theme change swaps colours only
- **WHEN** the theme's icon tint changes while the nodes keep their asset references
- **THEN** the next frame draws every icon in the new colour and no asset is resolved again

#### Scenario: No tint
- **WHEN** an asset is drawn without a tint
- **THEN** it looks as it does today, and `currentColor` in it is drawn as the browser draws it in an image

#### Scenario: Unsafe tint
- **WHEN** the tint is `red;" onload="x` or any text that is not a plain CSS colour
- **THEN** the asset is drawn without a tint and its markup is unchanged

#### Scenario: Invalidate drops tints
- **WHEN** a reference drawn with two tints is invalidated
- **THEN** both tinted images are released and the next draw asks the resolver again
