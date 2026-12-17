## Why

A Shift marquee added to the selection. Where a plain drag pans, Shift is what draws a
rectangle, so no rectangle could start a new selection, and several of them piled up.

## What Changes

- A marquee replaces the selection, with Shift or without.
- The primary modifier still toggles what is inside. Shift with it only adds, which keeps
  adding by rectangle possible.
- Clicks are unchanged.
- Breaking for an app whose users add with a Shift marquee.

## Capabilities

### Modified Capabilities
- `interaction`: what a marquee does to the selection.

## Impact

- The marquee tool in `view`. No names or options change.
