# Proposal

## Why

Painters follow the level of detail: zoomed out, they drop text, ports and then bodies.
HTML content on a node does not; the overlay layer places it at every zoom. Demos 5 and 9
had to ask for the detail level on every viewport change and hide their controls
themselves, and every host with controls in nodes would have to do the same.

## What Changes

- Overlay anchors take `minDetail`, a detail level (`"full"`, `"reduced"`, `"minimal"`,
  `"overview"`): the element shows at that level and above. Node anchors default to
  `"full"`, so content on a node goes away with the painters' text; world and viewport
  anchors default to `"overview"`, so menus and popovers show at every zoom. A popover
  anchored beside a node passes `minDetail: "overview"` to stay.
- React `NodeOverlay` gets a `minDetail` prop.
- Demo 5 drops its own hiding code; demo 9's controls hide without code.

Breaking for a host that shows node content at every zoom: it passes `minDetail: "overview"`.

## Impact

`src/view/interact/overlay/overlay-host.ts`, `src/view/mount-view.ts`,
`src/react/node-overlay.ts`, `docs/guide-view.md`, `docs/guide-react.md`, CHANGELOG, demo 5.
