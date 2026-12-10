# Proposal

## Why

The live demo is one large scene that mixes every feature: generic components with made-up
names, some icons, some devices that are half physical. A visitor cannot tell what the
library does, and a developer cannot tell which lines of code do what. A web library is
judged by its demos, so the site should show each feature on its own, with the code next
to it.

A gallery like this was built once (change `add-example-gallery`, seven demos, a smoke test,
a screenshot script and API findings) but never merged; it lives only on the old history
before the rewrite, under the local tag `pre-gallery-rebase2`. Since then the API has moved
(the tool contract went to `view/advanced`) and many features arrived (groups, reconnect,
tinted icons, capability defaults, the duplicate intent, two views of one model in the
browser tests). The old code is a source to port, not to copy.

## What Changes

- A gallery app in `examples/gallery`: an index page and one small page per feature area.
  Each page has the editor on the left and a quiet side panel on the right: a one-paragraph
  description, a short "Try this" list, settings that change the demo live with a line of
  explanation each, a legend for what the picture shows, a live readout of the state the
  demo is about, and a link to its source on GitHub. Demos use only the public entry points.
- Nine demos:
  1. First graph: node types, ports, mounting, pan and zoom, select, move, connect, copy
     and paste, the keyboard shortcuts, the context menu and grid snapping. Panel: the undo
     and redo stack as a list of entries, with the current position marked.
  2. Icons and symbols: SVG and raster pictures, one SVG in several tints, rotate and
     mirror. Panel: tint swatches, rotate and mirror buttons, a legend of the picture kinds.
  3. Connections: curved and orthogonal routing, segment editing, reconnecting an end,
     connection kinds with their own styles. Panel: routing and reconnect settings with a
     line of explanation each, a legend of the connection kinds and their line styles.
  4. Ports and rules: typed, dynamic, composite and undirected ports, port limits, a policy
     with reasons shown on hover, an asynchronous host validator, the choice picker. Panel:
     a legend of port types, the table of what may connect, the validator's delay, a log of
     refusals with their reasons.
  5. Node content: a custom node painter and an HTML overlay anchored to a node that
     follows it while dragged. Panel: overlay settings and a legend.
  6. Groups: create, rename, drag, drop to join, Ctrl or Cmd to leave, lock, pin. Panel: a
     legend of the frame icons and modifiers, and which node is in which group.
  7. Themes and views: light and dark, token overrides, and two views of one model with
     different themes and their own viewport and selection. Panel: theme switches and a few
     token controls.
  8. Host and saving: the view lock, read-only nodes by capability defaults, saving and
     loading a JSON document, delegated creation and the duplicate intent with a fake host
     that decides. Panel: lock and read-only switches, save and load with the JSON shown,
     the host's answer (accept or refuse) and a log of the intents it received.
  9. React app: only what React adds on top of the plain view: React components inside
     nodes and two-way editing of node data with undo. Red, Green and Blue nodes hold a
     channel value set by a React slider in each node (`NodeOverlay`, one undo step per
     drag) or by an inspector form for the selected node; a React readout inside a Colour
     node shows the value arriving at each input, with the source node's title ("not
     connected" for an empty input), and the mixed colour. The page says plainly that the
     library has no data flow: it stores nodes, ports and wires, and the page computes the
     colour from the wires (one small `mix.ts`), as a host would; the model is the store,
     read through hooks built on `useSyncExternalStore`. Panel: the `theme` prop and the
     overlay's `scale` prop; state = the inspector, the colour readout's note and the undo and
     redo stack with descriptive lines, each part naming the hook or component it uses. It
     replaces the old React demo, `examples/react`.
- The performance demo becomes gallery page 10 in the same layout: its controls become the
  settings, its frame and paint numbers move into the panel's state, and the description
  says what it measures and how to read the numbers. `examples/perf` stays for local
  benchmarking (`npm run demo:perf`), and the page reuses its code.
- The old plain JavaScript demo, which shows every feature at once with a wall of text over
  the canvas, is not on the site. It stays in the repository as the local developer sandbox
  (`npm run demo`). The old React demo is replaced by demo 9.
- `npm run demo:site` (added by `publish-live-demo`) builds the gallery into one folder, so
  the Pages workflow does not change.
- A browser smoke test mounts every gallery demo and fails on a console error.
- A screenshot script, ported from the old gallery, makes the README picture; the README
  opens with it, links to the live demo and says the demo is built from `main`.
- `notes.md` records public API gaps found while writing the demos. The old findings are
  checked again against today's API; the ones still true are carried over.

New requirements: a demo gallery, and a README that shows the editor.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `packaging`: a demo gallery served by the live demo site, and a README picture that
  links to it.

## Out of scope

- Tutorial pages for each demo: they belong to a later documentation site.
- Fixing the API gaps the demos find: each becomes a backlog item or its own change.
- Docking and junction demos: docking is planned but not built; junctions can follow once
  the gallery exists.
