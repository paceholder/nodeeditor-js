# Tasks

## 1. Overlay input

- [x] 1.1 `targetRole` in `input-scope.ts` with headless tests named for the overlay pointer modes rule
- [x] 1.2 `pointer` on overlay anchors, written as `data-nodeeditor-pointer`; defaults by anchor kind
- [x] 1.3 DOM input: press, hover, wheel and context menu use `targetRole`; browser tests: a press on a node overlay's padding drags the node, a press on its button does not, a menu keeps every press
- [x] 1.4 React `NodeOverlay` `pointer` prop
- [x] 1.5 Typing targets: checkbox, radio, range and button no longer keep focus; browser test

## 2. Policy and validator

- [x] 2.1 Default policy messages by port label and node title; tests
- [x] 2.2 `host-refused` code; connect preview draws it as incompatible; test

## 3. Theme

- [x] 3.1 Default icon tint from `textColor`; test

## 4. Demos and docs

- [x] 4.1 Demos 5 and 9 without the `!important` workaround; demo 4 refuses with `host-refused` and its legend drops the padlock (it keeps its own longer messages, a host pattern it shows; the demos keep `view.element.focus()` after a setting so keys work without a click on the canvas)
- [x] 4.2 `docs/guide-view.md`, `docs/interaction.md`, CHANGELOG; backlog
