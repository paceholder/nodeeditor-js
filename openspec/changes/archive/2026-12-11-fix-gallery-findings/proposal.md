# Proposal

## Why

Building the demo gallery showed five places where a host has to work around the library
(see the gallery notes in `changes/archive/2026-12-11-add-demo-gallery/notes.md`):

- HTML placed on a node takes every press, so the node cannot be selected or dragged under
  it. Demos 5 and 9 fight the view's inline `pointer-events: auto` with `!important`.
- After a click on a checkbox, radio button or slider in the page, a click on the canvas
  leaves focus there, so editor keys (`Cmd+Z`, `F`) do nothing. The view treats every
  `INPUT` as a text field.
- The default policy's refusal reasons name port IDs ("Port p12 has no free attachment").
  The connect preview shows them to users, so hosts rewrite them.
- A host validator that refuses for its own reason has to borrow `capability-denied`, which
  the connect preview draws as a padlock.
- An SVG drawn in `currentColor` comes out black when the theme sets no icon tint, nearly
  invisible on the dark default theme.

## What Changes

- **Overlay pointer modes.** An overlay anchor takes `pointer: "controls" | "all"`. With
  `"controls"`, only controls inside the overlay take a press (form fields, buttons, links,
  editable text, and elements marked `data-nodeeditor-control`); a press, a wheel turn or a
  pointer move anywhere else on it acts on the canvas underneath. With `"all"` the overlay
  keeps every pointer event, as today. Node anchors default to `"controls"`; world and
  viewport anchors (menus, popovers) default to `"all"`. React `NodeOverlay` gets a
  `pointer` prop. Keys from overlay content stay with the page, as today.
- **Typing targets.** Only text-like fields (text inputs, text areas, selects, editable
  text) keep focus and keys from the editor. A checkbox, radio button, range, button or
  colour input no longer does.
- **Refusal reasons in words.** The default policy's messages name ports by label and nodes
  by title, falling back to the ID only when there is none. Codes and entity IDs are
  unchanged.
- **Host refusal code.** A new rejection code `host-refused` for a validator's own reason;
  the connect preview draws it as an incompatible target (a cross) with the host's message.
- **Default icon tint.** A theme without `iconTint` tints `currentColor` icons with its
  `textColor`.

Breaking for hosts that relied on a node overlay taking every press: they pass
`pointer: "all"`. The package is pre-1.0.

## Impact

- Code: `src/view/interact/input` (target roles), `src/view/interact/overlay` (anchor option),
  `src/react/node-overlay.ts`, `src/core/edit/policy/default-policy.ts`,
  `src/core/base/result.ts`, the connect preview's target state, theme resolution.
- Demos 5 and 9 drop their `!important` workaround; demo 4 refuses with `host-refused`.
- Docs: `docs/guide-view.md` (overlays), `docs/interaction.md`, CHANGELOG.
