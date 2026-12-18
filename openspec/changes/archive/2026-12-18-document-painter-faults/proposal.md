# Proposal

## Why

The view already skips a painter that failed, until something changes, and shows the entity as failed, but
no requirement says so. The spec only covers that a throwing painter does not break the frame and
that the error is reported, so the behaviour has no rule to name in its tests.

## What Changes

- A requirement states the rule that is already built: a painter that throws for a node,
  connection or port is not called again for that entity until the entity, the painter or the
  theme changes, and the entity is drawn in an error state meanwhile.
- The existing browser tests are consolidated and named for the rule; no behaviour changes.

## Capabilities

### Modified Capabilities

- `canvas-view`: a failing painter is skipped for its entity and the entity shows an error state.

## Impact

`openspec/specs/canvas-view/spec.md`, `src/view/render/paint/painter-isolation.browser.test.ts`,
`src/view/render/paint/painter-faults.test.ts`, `openspec/backlog.md`.
